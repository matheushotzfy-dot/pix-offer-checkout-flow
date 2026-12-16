import { emailLayout, emailProduct, emailParagraph, escapeEmail } from "../_shared/email-layout.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { SITE_URL, shipmentItems } from "../_shared/shipping-brand.ts";
import { deliveryTimeline, deliveryDateLabel } from "../_shared/delivery-state.ts";
import { isPurchasedOrder } from "../_shared/order-status-rules.ts";
import { emailHeaders } from "../_shared/email-headers.ts";
import { TWILIO_ENABLED } from "../_shared/email-sender.ts";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!await authorizeEmailRequest(req)) return json({ error: "Unauthorized" }, 401);
  if (!TWILIO_ENABLED) return json({ error: "Email disabled" }, 503);
  try {
    const body = await req.json().catch(() => ({}));
    const limit = Math.max(1, Math.min(100, Number(body.limit) || 50));
    // A fixed cutoff defines this one-off campaign; orders arriving later keep their normal emails.
    const cutoff = "2026-12-05T07:17:00Z";
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const result = await db.from("orders").select("*,refund_requests(*)")
      .in("status", ["paid", "canceled", "refunded"]).eq("is_test", false)
      .lte("created_at", cutoff).is("status_broadcast_sent_at", null)
      .order("created_at").limit(limit);
    if (result.error) throw new Error(result.error.message);
    let sent = 0, failed = 0, skipped = 0;
    for (const order of result.data ?? []) {
      const refund = order.refund_requests?.[0];
      if (!isPurchasedOrder(order.status, refund?.previous_status)) {
        if (!body.dry_run) await db.from("orders").update({ status_broadcast_sent_at: new Date().toISOString() }).eq("id", order.id);
        skipped++; continue;
      }
      if (body.dry_run) continue;
      const claim = new Date().toISOString();
      const expired = new Date(Date.now() - 3 * 60 * 1000).toISOString();
      const claimed = await db.from("orders").update({ status_broadcast_claim_at: claim }).eq("id", order.id)
        .is("status_broadcast_sent_at", null).or(`status_broadcast_claim_at.is.null,status_broadcast_claim_at.lt.${expired}`).select("*,refund_requests(*)").maybeSingle();
      if (claimed.error) { failed++; continue; }
      if (!claimed.data) { skipped++; continue; }
      const current = claimed.data;
      try {
        const request = current.refund_requests?.[0];
        const code = current.id.slice(0, 8).toUpperCase();
        const tracking = `${SITE_URL}/rastreio/${code}`;
        const refundLink = `${SITE_URL}/reembolso/${code}?t=${encodeURIComponent(current.access_token)}`;
        const steps = deliveryTimeline(current.purchase_event_sent_at ?? current.created_at, current.address_city, current.address_state, current.delivered_at);
        const step = steps.at(-1);
        const title = request ? request.status === "completed" ? "Reembolso concluído" : "Solicitação de reembolso emitida" : current.status === "refunded" ? "Pedido reembolsado" : step?.title ?? "Pagamento confirmado";
        const detail = request ? request.status === "completed" ? "O atendimento registrou a conclusão da devolução." : `Seu pedido foi cancelado. A equipe devolverá o PIX para a mesma conta utilizada no pagamento em até 10 dias úteis da solicitação. Prazo: ${new Date(request.deadline_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Este aviso não é comprovante de transferência.` : current.status === "refunded" ? "Consulte o andamento da devolução no site." : `${step?.detail ?? ""}${step ? ` · ${deliveryDateLabel(step)}` : ""}. Trajeto e datas são previstos; a equipe confirma o recebimento.`;
        const items = shipmentItems(current);
        const text = `Vivenpro\nPedido ${code}\n${title}\n${detail}\n${items.join("\n")}\nRastrear: ${tracking}\nReembolso: ${refundLink}`;
        const html = emailLayout({
          title, eyebrow: "Status atual da compra", preview: `Pedido ${code} · ${title}`,
          code, trackingUrl: tracking, refundUrl: refundLink,
          tone: request || current.status === "refunded" ? "refund" : current.delivered_at ? "success" : "info",
          refundLabel: request || current.status === "refunded" ? "Acompanhar meu reembolso" : undefined,
          body: emailParagraph(`Olá, <strong>${escapeEmail(String(current.customer_name ?? "cliente").trim().split(/\s+/)[0])}</strong>! Veja a atualização do seu pedido.`)
            + emailParagraph(escapeEmail(detail)) + emailProduct(current, items),
        });
        const response = await sendSiteEmail({ to: [current.customer_email], subject: `Pedido ${code}: ${title}`, html, text, headers: emailHeaders(`status-broadcast-${code}`), tags: [{ name: "type", value: "status_broadcast" }] });
        if (!response.ok) { failed++; continue; }
        const saved = await db.from("orders").update({ status_broadcast_sent_at: new Date().toISOString() }).eq("id", current.id).eq("status_broadcast_claim_at", claim);
        if (saved.error) failed++; else sent++;
      } finally {
        await db.from("orders").update({ status_broadcast_claim_at: null }).eq("id", current.id).eq("status_broadcast_claim_at", claim);
      }
    }
    return json({ ok: failed === 0, candidates: result.data?.length ?? 0, sent, failed, skipped, dry_run: Boolean(body.dry_run), done: (result.data?.length ?? 0) === 0 });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Broadcast failed" }, 500); }
});