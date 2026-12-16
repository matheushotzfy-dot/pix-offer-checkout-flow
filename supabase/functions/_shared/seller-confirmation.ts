// Confirmação por e-mail de um pedido recebido de vendedor: mesmo conteúdo e
// mesmo provedor (Twilio) do envio normal, marcado como enviado só após aceite.
// deno-lint-ignore-file no-explicit-any
import { buildHtml, buildSubject, buildText } from "./order-email-content.ts";
import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "./email-sender.ts";
import { emailHeaders } from "./email-headers.ts";
import { sendSiteEmail } from "./site-email.ts";

/** Endereços reservados de teste (.invalid) nunca recebem e-mail. */
export const isUndeliverableAddress = (email: unknown): boolean =>
  typeof email !== "string" || /\.invalid$/i.test(email.trim()) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export async function sendSellerConfirmation(db: any, orderId: string): Promise<"sent" | "skipped" | "failed"> {
  if (!TWILIO_ENABLED) return "skipped";
  const { data: order, error } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error || !order) return "failed";
  if (order.status !== "paid" || order.is_test || order.confirmation_email_sent_at || isUndeliverableAddress(order.customer_email)) return "skipped";
  const res = await sendSiteEmail({
    from: FROM_EMAIL, to: [order.customer_email], reply_to: REPLY_TO,
    subject: buildSubject(order), html: buildHtml(order), text: buildText(order),
    headers: emailHeaders(order.id),
    tags: [{ name: "type", value: "order_confirmation" }, { name: "offer", value: "seller" }],
  });
  if (!res.ok) { console.error("seller confirmation rejected", res.status); return "failed"; }
  await db.from("orders").update({ confirmation_email_sent_at: new Date().toISOString() }).eq("id", order.id);
  return "sent";
}
