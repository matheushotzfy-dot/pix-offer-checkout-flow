// Webhook da VeoPag para compras de créditos (os pedidos da loja antiga usam veopag-webhook). O corpo nunca é confiável sozinho: usamos apenas o ID para
// localizar a compra e confirmamos o pagamento consultando a própria VeoPag.
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { settlePurchase } from "../_shared/veopag-settle.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pick(o: unknown, keys: string[]): string | null {
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  for (const k of keys) if (typeof r[k] === "string" && r[k]) return r[k] as string;
  for (const nest of ["data", "deposit", "transaction", "payload"]) {
    const v = pick(r[nest], keys); if (v) return v;
  }
  return null;
}

Deno.serve(async (req) => {
  // Créditos e painel do seller saíram do ar em 16/12/2026: a cobrança é por split fora daqui.
  if (Deno.env.get("SELLER_PANEL_OPEN") !== "true") {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { "Content-Type": "application/json" } });
  }
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "payload too large" }, 413);
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return json({ error: "invalid json" }, 400); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let purchaseId = pick(payload, ["external_id", "externalId"]);
  if (!purchaseId || !UUID.test(purchaseId)) {
    const tx = pick(payload, ["transaction_id", "transactionId", "txid"]);
    if (!tx) return json({ ok: true, ignored: "no id" });
    const { data } = await db.from("credit_purchases").select("id").eq("provider_order_id", tx).maybeSingle();
    if (!data) return json({ ok: true, ignored: "unknown transaction" });
    purchaseId = data.id as string;
  }

  try {
    const result = await settlePurchase(db, purchaseId);
    if (result === "not_found") return json({ ok: true, ignored: "unknown purchase" });
    return json({ ok: true, result });
  } catch (e) {
    console.error("credits-webhook settle failed", e instanceof Error ? e.message : e);
    return json({ error: "verification unavailable" }, 503); // VeoPag pode reenviar; o painel também reconsulta
  }
});
