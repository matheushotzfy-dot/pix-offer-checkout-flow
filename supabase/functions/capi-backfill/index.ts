// Backfill Purchase events to Meta CAPI for paid orders.
// Uses deterministic event_id `purchase_<orderId>` so meta-capi dedupes.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { buildPurchaseCustomData } from "../_shared/purchase-contents.ts";
import { SITE_URL } from "../_shared/shipping-brand.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPA_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = createClient(SUPA_URL, SERVICE_KEY);

interface Body {
  from?: string; // ISO
  to?: string;   // ISO
  onlyMissing?: boolean; // default true — skip orders that already have a success in capi_event_logs
  limit?: number;
}

function splitName(full?: string | null): { fn?: string; ln?: string } {
  if (!full) return {};
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { fn: parts[0] };
  return { fn: parts[0], ln: parts.slice(1).join(" ") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Rotina da loja antiga: desligada na plataforma de rastreio. Estava aberta a qualquer chamada
  // e não pode reenviar dados de clientes dos vendedores a serviços de anúncios.
  if (!Deno.env.get("STORE_CHECKOUT_OPEN")) {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  let body: Body = {};
  try { body = (await req.json()) as Body; } catch { /* allow empty */ }

  const onlyMissing = body.onlyMissing !== false;

  let q = admin.from("orders").select("*").eq("status", "paid").order("created_at", { ascending: true });
  if (body.from) q = q.gte("created_at", body.from);
  if (body.to)   q = q.lte("created_at", body.to);
  if (body.limit) q = q.limit(body.limit);

  const { data: orders, error } = await q;
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let sent = 0, skipped = 0, failed = 0;
  const errors: Array<{ id: string; error: string }> = [];

  for (const o of orders || []) {
    const eventId = `purchase_${o.id}`;

    if (onlyMissing) {
      const { data: existing } = await admin
        .from("capi_event_logs")
        .select("id")
        .eq("event_id", eventId)
        .eq("attempt_status", "success")
        .limit(1)
        .maybeSingle();
      if (existing) { skipped++; continue; }
    }

    const { fn, ln } = splitName(o.customer_name);

    const payload = {
      event_name: "Purchase",
      event_id: eventId,
      event_time: Math.floor(new Date(o.updated_at || o.created_at).getTime() / 1000),
      source: "backfill",
      action_source: "website",
      source_url: o.source_url || SITE_URL,
      order_id: o.id,
      user_data: {
        email: o.customer_email || undefined,
        phone: o.customer_phone || undefined,
        cpf: o.customer_cpf || undefined,
        first_name: fn,
        last_name: ln,
        city: o.address_city || undefined,
        state: o.address_state || undefined,
        zip: o.cep || undefined,
        country: "br",
        fbp: o.fbp || undefined,
        fbc: o.fbc || undefined,
        client_ip: o.client_ip || undefined,
        user_agent: o.user_agent || undefined,
        external_id: [o.id, o.visitor_id].filter(Boolean),
      },
      custom_data: buildPurchaseCustomData(o),
    };

    try {
      const res = await fetch(`${SUPA_URL}/functions/v1/meta-capi`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SERVICE_KEY}`,
          "apikey": SERVICE_KEY,
        },
        body: JSON.stringify(payload),
      });
      const txt = await res.text();
      if (!res.ok) {
        failed++;
        errors.push({ id: o.id, error: `HTTP ${res.status}: ${txt.slice(0, 200)}` });
      } else {
        sent++;
        // Mark for consistency with the live path
        await admin.from("orders").update({ purchase_event_sent_at: new Date().toISOString() }).eq("id", o.id);
      }
    } catch (e) {
      failed++;
      errors.push({ id: o.id, error: e instanceof Error ? e.message : String(e) });
    }

    // Gentle pacing to avoid Meta rate limits
    await new Promise((r) => setTimeout(r, 40));
  }

  return new Response(
    JSON.stringify({
      total: orders?.length || 0,
      sent,
      skipped,
      failed,
      errors: errors.slice(0, 20),
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
