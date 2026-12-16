import { emailLayout, emailOrderLinks, emailProduct, emailNotice, emailParagraph, escapeEmail } from "./email-layout.ts";
import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "./email-sender.ts";
import { sendSiteEmail } from "./site-email.ts";
import { emailHeaders } from "./email-headers.ts";
import { SITE_URL } from "./shipping-brand.ts";
import { refundItems, REFUND_BUSINESS_DAYS, type RefundOrderSource } from "./refund-rules.ts";
interface EmailOrder extends RefundOrderSource { id: string; customer_email: string; amount_cents: number; is_test?: boolean; access_token?: string }
export async function sendRefundEmail(order: EmailOrder, request: { id: string; previous_status: string; deadline_at: string }): Promise<boolean> {
  if (!TWILIO_ENABLED || order.is_test) return false;
  const code = order.id.slice(0, 8).toUpperCase();
  const items = refundItems(order).map(item => `${item.quantity} × ${item.title}${item.colors ? ` · ${item.colors}` : ""}`);
  const amount = (order.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const message = request.previous_status === "paid"
    ? `Solicitação de reembolso emitida. Seu reembolso será efetuado para a mesma conta utilizada no pagamento em até ${REFUND_BUSINESS_DAYS} dias úteis. A devolução será concluída pela nossa equipe; este aviso não é um comprovante bancário.`
    : "Seu pedido foi cancelado. Como o pagamento não foi confirmado, não há valor a devolver. Se você já pagou, acompanhe a confirmação pelo site.";
  const url = `${SITE_URL}/reembolso/${code}${order.access_token ? `?t=${encodeURIComponent(order.access_token)}` : ""}`;
  const links = emailOrderLinks(order.id, order.access_token);
  const html = emailLayout({
    title: "Solicitação de reembolso emitida", eyebrow: "Cancelamento e reembolso", tone: "refund",
    preview: `Pedido ${code}. Consulte o protocolo e o andamento da sua solicitação.`, code,
    trackingUrl: links.tracking, refundUrl: url, refundLabel: "Acompanhar meu reembolso",
    body: emailParagraph(`Pedido <strong>${code}</strong> cancelado. Confira abaixo os itens desta compra.`)
      + emailProduct({ ...order }, items)
      + emailNotice("Informações da solicitação", escapeEmail(message), "refund")
      + emailParagraph(`Protocolo: <strong style="word-break:break-all;">${escapeEmail(request.id)}</strong>`)
      + emailParagraph("Muito obrigado! 🙂"),
  });
  const text = `Vivenpro\nPedido ${code} cancelado\n\n${items.join("\n")}\nValor da compra: ${amount}\n\n${message}\nProtocolo: ${request.id}\nRastrear pedido: ${links.tracking}\nAcompanhar reembolso: ${url}\nMuito obrigado! 🙂`;
  try {
    const response = await sendSiteEmail({ from: FROM_EMAIL, reply_to: REPLY_TO, to: [order.customer_email], subject: `${order.is_test ? "[TESTE — sem cobrança real] " : ""}Pedido ${code} cancelado — solicitação de reembolso`, text: `${order.is_test ? "TESTE SEM COBRANÇA REAL. Não há dinheiro a devolver neste teste.\n\n" : ""}${text}`,
        html, headers: emailHeaders(`refund-${request.id}`) });
    if (!response.ok) { console.error("refund email rejected", response.status); return false; }
    return true;
  } catch { console.error("refund email network failure"); return false; }
}