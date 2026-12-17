import { legacyStoreClosed } from "../_shared/legacy-store.ts";
// Edge function: flow-webhook
// Recebe os avisos da Flow (Payflows) enviados ao callbackUrl de cada cobrança.
// Esses avisos NÃO são assinados, então o corpo nunca é confiado: consultamos
// GET /v1/transactions?id= com as nossas chaves e usamos status/valor da própria Flow.
// Depois repassamos ao processador comum (veopag-webhook), que atualiza o pedido
// e dispara e-mail, CAPI e UTMify (deduplicados).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { fetchFlowTransaction, flowStatus, loadFlowKeys } from "../_shared/flow.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const TX_ID = /^[A-Za-z0-9_-]{3,100}$/;
const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method !== "POST") return json({ ok: true });
  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const txId = String(body?.transaction?.id || "");
  console.log("flow-webhook", { txId, event: body?.event, status: body?.transaction?.status });
  if (!TX_ID.test(txId)) return json({ ok: true, ignored: "no transaction id" });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const keys = await loadFlowKeys(supabase);
  if (!keys) return json({ error: "not configured" }, 500);

  const tx = await fetchFlowTransaction(keys, { id: txId });
  if (tx.status === 404) return json({ ok: true, ignored: "transaction not found" });
  if (!tx.ok) {
    console.error("flow-webhook: consulta falhou", tx.status, tx.text.slice(0, 300));
    return json({ error: "transaction lookup failed" }, 502); // a Flow tenta de novo
  }

  const externalId = String(tx.data.externalId || "");
  if (!UUID.test(externalId)) return json({ ok: true, ignored: "unknown order" });
  const { data: order } = await supabase.from("orders").select("amount_cents").eq("id", externalId).maybeSingle();
  if (!order) return json({ ok: true, ignored: "order not found" });
  const paidCents = Number.isFinite(Number(tx.data.amountInCents))
    ? Number(tx.data.amountInCents) : Math.round(Number(tx.data.amount) * 100);
  if (paidCents !== (order as { amount_cents: number }).amount_cents) {
    console.error("flow-webhook: valor divergente", { externalId, paidCents });
    return json({ ok: true, ignored: "amount mismatch" });
  }

  const status = flowStatus(tx.data.status);
  const fwd = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/veopag-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({
      type: "Deposit", external_id: externalId, transaction_id: tx.data.id, status,
      amount: paidCents / 100, payer_cpf: body?.client?.cpf ?? null,
    }),
  });
  // Sem 2xx a Flow reenvia (1 min, 5 min, 30 min, 2 h, 6 h) — útil se o processador falhar.
  return json({ ok: fwd.ok, status }, fwd.ok ? 200 : 502);
});
