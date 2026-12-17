import { legacyStoreClosed } from "../_shared/legacy-store.ts";
// Edge function: mangofy-webhook
// Recebe postbacks da Mangofy. O corpo NUNCA é confiado: consultamos
// GET /payment/:code com a nossa API key e usamos status/valor da própria Mangofy.
// Depois repassamos ao processador comum (veopag-webhook), que atualiza o pedido
// e dispara e-mail, CAPI e UTMify (deduplicados).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { MANGOFY_BASE, mangofyHeaders, mangofyStatus } from "../_shared/mangofy.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const CODE = /^[A-Za-z0-9_-]{3,100}$/;
const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method !== "POST") return json({ ok: true });
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const code = String(body?.payment_code || "");
  console.log("mangofy-webhook", { code, status: body?.payment_status, external: body?.external_code });
  if (!CODE.test(code)) return json({ ok: true, ignored: "no payment code" });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows } = await supabase.from("configurations").select("key,value").in("key", ["MANGOFY_API_KEY", "MANGOFY_STORE_CODE"]);
  const cfg = Object.fromEntries((rows || []).map((r: { key: string; value: string }) => [r.key, r.value]));
  if (!cfg.MANGOFY_API_KEY || !cfg.MANGOFY_STORE_CODE) return json({ error: "not configured" }, 500);

  const res = await fetch(`${MANGOFY_BASE}/payment/${encodeURIComponent(code)}`, { headers: mangofyHeaders(cfg.MANGOFY_API_KEY, cfg.MANGOFY_STORE_CODE) });
  const text = await res.text();
  let pay: any = null; try { const j = JSON.parse(text); pay = j?.data ?? j; } catch { /* ignore */ }
  if (!res.ok || !pay?.payment_code) {
    console.error("mangofy-webhook: consulta falhou", res.status, text.slice(0, 300));
    return json({ error: "payment lookup failed" }, 502); // Mangofy tenta de novo
  }

  const externalId = String(pay.external_code || "");
  if (!UUID.test(externalId)) return json({ ok: true, ignored: "unknown order" });
  const { data: order } = await supabase.from("orders").select("amount_cents").eq("id", externalId).maybeSingle();
  if (!order) return json({ ok: true, ignored: "order not found" });
  if (Number(pay.payment_amount) !== (order as { amount_cents: number }).amount_cents) {
    console.error("mangofy-webhook: valor divergente", { externalId, amount: pay.payment_amount });
    return json({ ok: true, ignored: "amount mismatch" });
  }

  const status = mangofyStatus(pay.payment_status);
  const fwd = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/veopag-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({
      type: "Deposit", external_id: externalId, transaction_id: pay.payment_code, status,
      amount: Number(pay.payment_amount) / 100, payer_cpf: pay.customer?.document ?? null,
    }),
  });
  return json({ ok: fwd.ok, status });
});
