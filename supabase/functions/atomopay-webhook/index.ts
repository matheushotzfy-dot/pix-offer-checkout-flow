import { legacyStoreClosed } from "../_shared/legacy-store.ts";
// Edge function: atomopay-webhook
// Recebe eventos sale.* da ÁtomoPay. O corpo NUNCA é confiado: consultamos
// GET /sales/:id com a nossa API key e usamos o status/valor retornados pela
// ÁtomoPay. Depois repassamos ao processador comum (veopag-webhook), que já
// atualiza o pedido e dispara CAPI, UTMify e e-mail (deduplicados).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const ATOMOPAY_BASE = "https://appv2.atomopay.com.br/api";
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method !== "POST") return json({ ok: true });
  const raw = await req.text();
  // Assinatura HMAC-SHA256 de `timestamp.body` (docs ÁtomoPay), janela de 5 min.
  const secret = Deno.env.get("ATOMOPAY_WEBHOOK_SECRET") || Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  if (!secret) return json({ error: "not configured" }, 500);
  const ts = req.headers.get("x-brpagg-timestamp") || "";
  const sig = (req.headers.get("x-brpagg-signature") || "").replace(/^sha256=/i, "").toLowerCase();
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!ts || !sig || !Number.isFinite(age) || age > 300) {
    console.warn("atomopay-webhook: assinatura ausente ou expirada");
    return json({ error: "invalid signature" }, 401);
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${ts}.${raw}`)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  let diff = expected.length ^ sig.length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  if (diff !== 0) {
    console.warn("atomopay-webhook: assinatura inválida");
    return json({ error: "invalid signature" }, 401);
  }

  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "invalid json" }, 400); }

  const event = String(body?.event || "");
  const saleId = String(body?.data?.id || "");
  console.log("atomopay-webhook", { event, saleId, externalId: body?.data?.externalId });
  if (!event.startsWith("sale.")) return json({ ok: true, ignored: "non-sale event" });
  if (!UUID.test(saleId)) return json({ ok: true, ignored: "no sale id" });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await supabase.from("configurations").select("value").eq("key", "ATOMOPAY_API_KEY").maybeSingle();
  const apiKey = (row as { value?: string } | null)?.value || Deno.env.get("ATOMOPAY_API_KEY") || Deno.env.get("STRIPE_LIVE_API_KEY") || "";
  if (!apiKey) return json({ error: "not configured" }, 500);

  // Verificação na fonte
  const res = await fetch(`${ATOMOPAY_BASE}/sales/${saleId}`, { headers: { "x-api-key": apiKey, Accept: "application/json" } });
  const text = await res.text();
  let sale: any = null; try { sale = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok || !sale?.id) {
    console.error("atomopay-webhook: consulta falhou", res.status, text.slice(0, 500));
    return json({ error: "sale lookup failed" }, 502); // ÁtomoPay tentará de novo
  }

  const st = String(sale.status || "").toLowerCase();
  const status = st === "paid" ? "COMPLETED"
    : st === "refunded" ? "REFUNDED"
    : st === "failed" || st === "expired" ? "FAILED"
    : "PENDING";

  // Só aceita o pedido indicado pela própria ÁtomoPay e com o mesmo valor.
  const externalId: string | undefined = sale.externalId ?? undefined;
  if (externalId) {
    const { data: order } = await supabase.from("orders").select("amount_cents").eq("id", externalId).maybeSingle();
    if (order && Math.round(Number(sale.amount) * 100) !== (order as { amount_cents: number }).amount_cents) {
      console.error("atomopay-webhook: valor divergente", { externalId, amount: sale.amount });
      return json({ ok: true, ignored: "amount mismatch" });
    }
  }

  const fwd = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/veopag-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    body: JSON.stringify({
      type: "Deposit",
      external_id: externalId,
      transaction_id: sale.id,
      status,
      amount: Number(sale.amount),
      payer_cpf: sale.payerDocument ?? sale.customer?.document ?? null,
    }),
  });
  return json({ ok: fwd.ok, status });
});
