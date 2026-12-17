import { legacyStoreClosed } from "../_shared/legacy-store.ts";
// Edge function: bspay-webhook
// Recebe o evento `cashin.confirmed` da BSPay. Como a BSPay assina com um
// callback_secret que pode não estar configurado, a confirmação NUNCA é
// confiada ao corpo: consultamos a transação na API da BSPay e só marcamos
// como pago se ela estiver `confirmed` com o mesmo valor. Depois repassamos
// ao processador comum (veopag-webhook), que já dispara CAPI, UTMify e e-mail.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method !== "POST") return json({ ok: true });
  let body: any;
  try { body = JSON.parse(await req.text()); } catch { return json({ error: "invalid json" }, 400); }

  const event = req.headers.get("x-bspay-event") || body?.event || body?.type || "";
  const d = body?.data ?? body ?? {};
  const transactionId: string | undefined = d.transaction_id;
  const externalId: string | undefined = d.external_id;
  console.log("bspay-webhook", { event, transactionId, externalId, status: d.status });
  if (!transactionId && !externalId) return json({ ok: true, ignored: "no id" });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows } = await supabase.from("configurations").select("key,value")
    .in("key", ["BSPAY_CLIENT_ID", "BSPAY_CLIENT_SECRET"]);
  const cfg: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) cfg[r.key] = r.value;
  if (!cfg.BSPAY_CLIENT_ID || !cfg.BSPAY_CLIENT_SECRET) return json({ error: "not configured" }, 500);

  // Verificação na fonte
  const tok = await fetch("https://api.bspay.co/v2/oauth/token", {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${cfg.BSPAY_CLIENT_ID}:${cfg.BSPAY_CLIENT_SECRET}`)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials" }),
  }).then((r) => r.json()).catch(() => null);
  const accessToken = tok?.access_token ?? tok?.data?.access_token;
  if (!accessToken) return json({ error: "auth failed" }, 502); // BSPay tentará de novo

  const list = await fetch("https://api.bspay.co/v2/account/transactions/list", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(transactionId ? { transaction_id: transactionId } : { external_id: externalId }),
  }).then((r) => r.json()).catch(() => null);
  const items: any[] = list?.data?.transactions ?? list?.data?.items ?? list?.data ?? [];
  const tx = (Array.isArray(items) ? items : []).find((t) =>
    (transactionId && t.transaction_id === transactionId) || (externalId && t.external_id === externalId));
  if (!tx) {
    console.warn("bspay-webhook: transação não encontrada na BSPay", { transactionId, externalId, list });
    return json({ error: "tx not found" }, 404);
  }

  const st = String(tx.status || "").toLowerCase();
  const status = st === "confirmed" || st === "paid" || st === "completed" ? "COMPLETED"
    : st === "refunded" ? "REFUNDED"
    : st === "cancelled" || st === "canceled" || st === "failed" || st === "expired" ? "FAILED"
    : "PENDING";

  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/veopag-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({
      type: "Deposit",
      external_id: tx.external_id ?? externalId,
      transaction_id: tx.transaction_id ?? transactionId,
      status,
      amount: Number(tx.amount),
      payer_cpf: tx.payer?.document ?? null,
    }),
  });
  return json({ ok: res.ok, status });
});
