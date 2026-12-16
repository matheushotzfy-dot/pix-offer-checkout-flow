import { emailLayout, emailOrderLinks, emailProduct, emailParagraph, emailNotice, escapeEmail, emailTheme } from "./email-layout.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { canSendPixEmail, type PixEmailStage, type PixEmailState } from "./pix-email-rules.ts";
import { SITE_URL, shipmentItems } from "./shipping-brand.ts";
import { REPLY_TO, TWILIO_ENABLED } from "./email-sender.ts";
import { emailHeaders } from "./email-headers.ts";
import { sendSiteEmail } from "./site-email.ts";

export interface PixEmailOrder extends PixEmailState {
  id: string;
  access_token: string;
  customer_email: string;
  customer_name: string;
  amount_cents: number;
  [key: string]: unknown;
}
export function pixEmailContent(order: PixEmailOrder, stage: PixEmailStage) {
  const code = order.id.slice(0, 8).toUpperCase();
  const token = encodeURIComponent(order.access_token);
  const payment = `${SITE_URL}/pix/${order.id}?t=${token}`;
  const refund = `${SITE_URL}/reembolso/${code}?t=${token}`;
  const tracking = `${SITE_URL}/rastreio/${code}`;
  const amount = (order.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const title = stage === "generated" ? "Seu PIX está pronto" : "Seu pagamento ainda está pendente";
  const items = shipmentItems(order);
  const text = `Vivenpro\n${title}\nPedido ${code}\n${items.join("\n")}\nTotal: ${amount}\nConcluir pagamento: ${payment}\nPIX copia e cola: ${order.pix_code}\nRastreio após confirmação: ${tracking}\nCancelamento e reembolso: ${refund}\nSe já pagou, aguarde a confirmação e desconsidere este aviso.`;
  const links = emailOrderLinks(order.id, order.access_token);
  const html = emailLayout({
    title, eyebrow: "Aguardando pagamento", tone: "info", code,
    preview: `${title}. Pedido ${code} · ${amount}.`,
    trackingUrl: tracking, refundUrl: refund,
    primaryAction: { label: "Concluir pagamento PIX", url: links.payment },
    body: emailParagraph(`Olá, <strong>${escapeEmail(order.customer_name.trim().split(/\s+/)[0] || "cliente")}</strong>! ${stage === "generated" ? "Seu código PIX foi gerado. Confira os produtos escolhidos e conclua o pagamento." : "Seu pedido ainda aguarda a confirmação do PIX. Você pode retomar o pagamento pelo botão abaixo."}`)
      + emailProduct(order)
      + emailNotice("PIX copia e cola", `<div style="font-family:Consolas,monospace;font-size:11px;line-height:1.7;word-break:break-all;overflow-wrap:anywhere;color:${emailTheme.foreground};">${escapeEmail(order.pix_code)}</div>`)
      + emailParagraph("O rastreio será atualizado após a confirmação do pagamento. Se já pagou, aguarde a confirmação e desconsidere este aviso."),
  });
  return { subject: `Pedido ${code} — ${title}`, html, text };
}

/** Conditional claims prevent overlapping cron/generated calls from double-sending. */
export async function dispatchPixEmail(db: SupabaseClient, orderId: string, stage: PixEmailStage, toOverride?: string, dryRun = false) {
  const { data, error } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ok: false, skipped: "not_found" };
  const order = data as PixEmailOrder;
  if (!canSendPixEmail(order, stage, new Date(), Boolean(toOverride))) return { ok: true, skipped: "ineligible" };
  const content = pixEmailContent(order, stage);
  if (dryRun) return { ok: true, dry_run: true, ...content };
  if (!TWILIO_ENABLED) return { ok: true, skipped: "email_disabled" };
  const field = stage === "generated" ? "pix_generated_email_sent_at" : "pix_recovery_email_sent_at";
  const claim = new Date().toISOString();
  if (!toOverride) {
    const expired = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const claimed = await db.from("orders").update({ pix_email_claim_at: claim }).eq("id", orderId)
      .in("status", ["pending", "waiting_payment"]).is(field, null)
      .or(`pix_email_claim_at.is.null,pix_email_claim_at.lt.${expired}`).select("id").maybeSingle();
    if (claimed.error) throw new Error(claimed.error.message);
    if (!claimed.data) return { ok: true, skipped: "claimed_or_paid" };
  }
  try {
    // Re-read payment immediately before talking to Twilio; a paid order must not be reminded.
    const current = await db.from("orders").select("status").eq("id", orderId).single();
    if (current.error) throw new Error(current.error.message);
    if (!["pending", "waiting_payment"].includes(current.data.status)) return { ok: true, skipped: "paid_or_canceled" };
    const response = await sendSiteEmail({ ...content, to: [toOverride || order.customer_email], reply_to: REPLY_TO,
      subject: `${toOverride ? "[TESTE — sem cobrança real] " : ""}${content.subject}`,
      headers: emailHeaders(`pix-${stage}-${order.id}`, stage === "recovery" ? REPLY_TO : undefined), tags: [{ name: "type", value: `pix_${stage}` }] });
    const result = await response.json();
    if (!response.ok) return { ok: false, status: response.status, details: result };
    if (!toOverride) {
      const saved = await db.from("orders").update({ [field]: new Date().toISOString() }).eq("id", orderId).eq("pix_email_claim_at", claim);
      if (saved.error) throw new Error(saved.error.message);
    }
    return { ok: true, ...result };
  } finally {
    if (!toOverride) await db.from("orders").update({ pix_email_claim_at: null }).eq("id", orderId).eq("pix_email_claim_at", claim);
  }
}