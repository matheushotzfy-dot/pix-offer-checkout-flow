import { utmifyDate } from "../_shared/utmify-date.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { utmifyCommission } from "../_shared/utmify-fee.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Rotina da loja antiga: desligada na plataforma de rastreio. Estava aberta a qualquer chamada
  // e não pode reenviar dados de clientes dos vendedores a serviços de anúncios.
  if (!Deno.env.get("STORE_CHECKOUT_OPEN")) {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const body = await req.json().catch(() => ({}));
  const amountCents: number = body.amountCents ?? 183000;
  const orderId: string = body.orderId ?? `manual_${Date.now()}`;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: cfg } = await supabase
    .from("configurations")
    .select("value")
    .eq("key", "UTMIFY_API_TOKEN")
    .maybeSingle();
  const token = cfg?.value || Deno.env.get("UTMIFY_API_TOKEN");
  if (!token) {
    return new Response(JSON.stringify({ error: "no UTMIFY_API_TOKEN" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const manualSku = utmifyProductName({ offer_type: body.offerType ?? "single" });
  const now = utmifyDate();
  const payload = {
    orderId,
    platform: "BeautyFlash",
    paymentMethod: "pix",
    status: "paid",
    createdAt: now,
    approvedDate: now,
    customer: {
      name: body.name ?? "Cliente Manual",
      email: body.email ?? "manual@bodyaction.com",
      phone: body.phone ?? "11999999999",
      document: body.document ?? "00000000000",
    },
    products: [{
      id: manualSku,
      name: manualSku,
      planId: manualSku,
      planName: manualSku,
      quantity: 1,
      priceInCents: amountCents,
    }],
    trackingParameters: { src: null, sck: null, utm_source: null, utm_medium: null, utm_campaign: null, utm_term: null, utm_content: null },
    commission: utmifyCommission(amountCents),
  };

  const res = await fetch("https://api.utmify.com.br/api-credentials/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-token": token },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  return new Response(JSON.stringify({ ok: res.ok, status: res.status, response: text, sent: payload }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});