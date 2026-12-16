// One-shot backfill: envia todas as vendas pagas de hoje (>= 00:00 BRT) para a UTMify.
import { utmifyDate } from "../_shared/utmify-date.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { utmifyCommission } from "../_shared/utmify-fee.ts";
import { utmifyTracking } from "../_shared/utmify-tracking.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Rotina da loja antiga: desligada na plataforma de rastreio. Estava aberta a qualquer chamada
  // e não pode reenviar dados de clientes dos vendedores a serviços de anúncios.
  if (!Deno.env.get("STORE_CHECKOUT_OPEN")) {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dry") === "1";
  // 00:00 Brasília = 03:00 UTC
  const sinceParam = url.searchParams.get("since") || "2026-07-11T03:00:00+00:00";

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: cfg } = await supabase
    .from("configurations")
    .select("value")
    .eq("key", "UTMIFY_API_TOKEN")
    .maybeSingle();
  const token = (cfg as { value?: string } | null)?.value || Deno.env.get("UTMIFY_API_TOKEN");
  if (!token) {
    return new Response(JSON.stringify({ error: "no UTMIFY_API_TOKEN" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const cutoff = url.searchParams.get("cutoff") || "2026-07-11T20:35:00+00:00";
  const limit = parseInt(url.searchParams.get("limit") || "80", 10);
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, offer_type, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, postsell_kit, quantity, colors, amount_cents, customer_name, customer_email, customer_phone, customer_cpf, src, sck, utm_source, utm_medium, utm_campaign, utm_term, utm_content, created_at, updated_at, utmify_purchase_sent_at")
    .eq("status", "paid")
    .gte("updated_at", sinceParam)
    .or(`utmify_purchase_sent_at.is.null,utmify_purchase_sent_at.lt.${cutoff}`)
    .order("updated_at", { ascending: true })
    .limit(limit);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const results: Array<{ id: string; ok: boolean; status?: number; err?: string }> = [];
  let sent = 0, failed = 0;

  for (const o of orders ?? []) {
    const sku = utmifyProductName(o as never);
    const approved = utmifyDate(o.updated_at as string);
    const created = utmifyDate(o.created_at as string);

    // Send BOTH: waiting_payment + paid (UTMify requires the pending row to exist first).
    const basePayload = {
      orderId: o.id,
      platform: "BeautyFlash",
      paymentMethod: "pix",
      createdAt: created,
      customer: {
        name: o.customer_name,
        email: o.customer_email,
        phone: (o.customer_phone || "").toString(),
        document: (o.customer_cpf || "").toString(),
      },
      products: [{
        id: sku, name: sku, planId: sku, planName: sku,
        quantity: o.quantity, priceInCents: o.amount_cents,
      }],
      trackingParameters: utmifyTracking(o),
      commission: utmifyCommission(o.amount_cents),
    };

    if (dryRun) {
      results.push({ id: o.id as string, ok: true });
      continue;
    }

    try {
      // 1) waiting_payment
      await fetch("https://api.utmify.com.br/api-credentials/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-token": token },
        body: JSON.stringify({ ...basePayload, status: "waiting_payment", approvedDate: null }),
      });
      // 2) paid
      const res = await fetch("https://api.utmify.com.br/api-credentials/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-token": token },
        body: JSON.stringify({ ...basePayload, status: "paid", approvedDate: approved }),
      });
      if (res.ok) {
        sent++;
        results.push({ id: o.id as string, ok: true, status: res.status });
        await supabase.from("orders").update({ utmify_purchase_sent_at: new Date().toISOString() }).eq("id", o.id);
      } else {
        failed++;
        const txt = await res.text();
        results.push({ id: o.id as string, ok: false, status: res.status, err: txt.slice(0, 200) });
      }
    } catch (e) {
      failed++;
      results.push({ id: o.id as string, ok: false, err: String(e).slice(0, 200) });
    }
    // small throttle
    await new Promise((r) => setTimeout(r, 100));
  }

  return new Response(JSON.stringify({
    total: orders?.length ?? 0, sent, failed, since: sinceParam, dryRun, results,
  }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
