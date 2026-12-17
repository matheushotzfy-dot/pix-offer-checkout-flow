import { emailLayout, emailOrderLinks, emailProduct, emailParagraph, emailNotice, escapeEmail } from "./email-layout.ts";
/**
 * Conteúdo do e-mail de confirmação de pedido.
 *
 * Uma única fonte para o HTML, o texto e o assunto: quem envia por Resend
 * e quem envia por Twilio usam exatamente a mesma mensagem, para que um
 * teste de entregabilidade compare só o provedor, nunca o conteúdo.
 */
import { kitOrderLabel, hasFiveBump, fiveOrderLabel } from "../_shared/umbrella-bump.ts";
import { computeMilestones, fmtBR } from "../_shared/tracking-timeline.ts";
import {
  SITE_URL, OFFER_TITLES,
  baseQuantity, isKitOrder, isSprayOrder, resolveOfferId, brushExtra, offerTitleWithColors, sellerItems, shipmentItems } from "../_shared/shipping-brand.ts";
import { EMAIL_BRAND } from "./email-sender.ts";

/** Pedido recebido de um vendedor pela plataforma de rastreio. */
export function isSellerOrder(order: any): boolean {
  return Boolean(order?.store_id) && sellerItems(order).length > 0;
}

/** Pedido filho (Kit Ritual ou Spray Firminha) criado em oferta pós-pagamento. */
export function isKit(order: any): boolean {
  return isKitOrder(order) || isSprayOrder(order);
}

/** O kit viaja na remessa do pedido original — o rastreio é o do pai. */
export function shipmentId(order: any): string {
  return isKit(order) && order?.parent_order_id ? String(order.parent_order_id) : String(order.id);
}

/** Previsão real de entrega, calculada com coleta às 17h e trecho por estado. */
export function deliveryEstimate(order: any): string {
  const paidAt = order?.purchase_event_sent_at ?? order?.updated_at ?? order?.created_at ?? new Date().toISOString();
  const m = computeMilestones(paidAt, String(order?.address_state ?? "SP"));
  return fmtBR(m.arrivalAtCity);
}


export function maskCPF(cpf: string) {
  const d = (cpf || "").replace(/\D/g, "");
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.***.***-${d.slice(9, 11)}`;
}

export function buildHtml(order: Record<string, unknown>) {
  const trackingCode = shipmentId(order).slice(0, 8).toUpperCase();
  const links = emailOrderLinks(String(order.id), String(order.access_token ?? ""), trackingCode);
  const firstName = String(order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const address = [
    `${order.address_street ?? ""}, ${order.address_number ?? ""}`,
    order.address_complement, order.address_neighborhood,
    `${order.address_city ?? ""} - ${order.address_state ?? ""}`, `CEP ${order.cep ?? ""}`,
  ].filter(Boolean).join(" · ");
  if (isSellerOrder(order)) {
    return emailLayout({
      title: "Seu pedido está a caminho!", eyebrow: "Pedido confirmado", tone: "success",
      preview: `${firstName}, seu pedido ${trackingCode} já pode ser rastreado. Veja produtos, valor e acompanhe a entrega.`,
      code: trackingCode, trackingUrl: links.tracking, refundUrl: links.refund,
      body: emailParagraph(`Olá, <strong>${escapeEmail(firstName)}</strong>! Recebemos o seu pedido e ele já entrou em <strong>separação</strong> no nosso centro de distribuição. A partir de agora você acompanha cada etapa da entrega pelo botão <strong>Rastrear pedido</strong>, e avisamos por e-mail sempre que o pacote avançar.`)
        + emailProduct(order)
        + emailNotice("Entrega do seu pedido", `Previsão de chegada: <strong>${escapeEmail(deliveryEstimate(order))}</strong>.<br>Coleta às 17h em dias úteis. Acompanhe as datas previstas no rastreio.`)
        + emailNotice("Endereço de entrega", `<strong>${escapeEmail(order.customer_name)}</strong> · CPF ${escapeEmail(maskCPF(String(order.customer_cpf ?? "")))}<br>${escapeEmail(address)}`),
    });
  }
  return emailLayout({
    title: "Pagamento confirmado!", eyebrow: "Compra confirmada", tone: "success",
    preview: `${firstName}, recebemos seu pagamento. Veja seus produtos e acompanhe seu pedido.`,
    code: trackingCode, trackingUrl: links.tracking, refundUrl: links.refund,
    body: emailParagraph(`Olá, <strong>${escapeEmail(firstName)}</strong>! Recebemos seu pagamento e seu pedido já entrou em <strong>separação</strong>. Você receberá atualizações a cada etapa da entrega.`)
      + emailProduct(order)
      + (isKit(order) ? emailParagraph("Este item segue na <strong>mesma remessa do seu pedido anterior</strong>.") : "")
      + emailNotice("Entrega do seu pedido", `Previsão de chegada: <strong>${escapeEmail(deliveryEstimate(order))}</strong>.<br>Coleta às 17h em dias úteis. Acompanhe as datas previstas no rastreio.`)
      + emailNotice("Endereço de entrega", `<strong>${escapeEmail(order.customer_name)}</strong> · CPF ${escapeEmail(maskCPF(String(order.customer_cpf ?? "")))}<br>${escapeEmail(address)}`)
      + emailParagraph("<strong>Garantia de 7 dias:</strong> se não amar, devolvemos 100% do valor.")
      + emailParagraph(`<a href="${escapeEmail(links.order)}">Ver todos os detalhes da compra</a>`),
  });
}

export function buildText(order: any) {
  const trackingCode = shipmentId(order).slice(0, 8).toUpperCase();
  const trackingLink = `${SITE_URL}/rastreio/${trackingCode}`;
  const orderLink = `${SITE_URL}/obrigado/${order.id}?t=${encodeURIComponent(order.access_token)}`;
  const productTitle = isKit(order) ? (OFFER_TITLES[resolveOfferId(order)] || "Vivenpro · Guarda-chuva dobrável") : offerTitleWithColors(order);
  const amount = (order.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const firstName = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  if (isSellerOrder(order)) {
    return `Ola ${firstName},

Seu pedido foi recebido para entrega e ja entrou em separacao.

PRODUTOS:
${shipmentItems(order).join("\n")}
Valor: ${amount}

Codigo de rastreio: ${trackingCode}
Rastrear pedido: ${trackingLink}
Cancelamento e reembolso: ${SITE_URL}/reembolso/${String(order.id).slice(0, 8).toUpperCase()}?t=${encodeURIComponent(order.access_token)}

Endereco de entrega:
${order.customer_name}
${order.address_street}, ${order.address_number}${order.address_complement ? " - " + order.address_complement : ""}
${order.address_neighborhood} - ${order.address_city}/${order.address_state}
CEP ${order.cep}

Previsao de entrega: ${deliveryEstimate(order)} (coleta as 17h em dias uteis).

${EMAIL_BRAND}
${SITE_URL}
`;
  }
  return `Ola ${firstName},

Recebemos seu pagamento e seu pedido ja entrou em separacao.

PEDIDO: ${productTitle}
${isKit(order) ? `${productTitle} — vinculado à mesma remessa.` : `Quantidade: ${baseQuantity(order)}`}${order.upsell_bottle ? "\n+ Item extra - R$ 14,99" : ""}${order.upsell_clarinha ? "\n+ Item adicional de compra anterior" : ""}${order.upsell_kit ? `\n${kitOrderLabel(order)}` : ""}${hasFiveBump(order) ? `\n${fiveOrderLabel(order)}` : ""}${order.upsell_spray ? "\n+ Oferta complementar" : ""}${brushExtra(order) ? `\n${brushExtra(order)}` : ""}
Valor: ${amount}

Codigo de rastreio: ${trackingCode}

Rastrear pedido: ${trackingLink}
Ver detalhes: ${orderLink}
Cancelamento e reembolso: ${SITE_URL}/reembolso/${String(order.id).slice(0, 8).toUpperCase()}?t=${encodeURIComponent(order.access_token)}

Endereco de entrega:
${order.customer_name}
${order.address_street}, ${order.address_number}${order.address_complement ? " - " + order.address_complement : ""}
${order.address_neighborhood} - ${order.address_city}/${order.address_state}
CEP ${order.cep}

Previsao de entrega: ${deliveryEstimate(order)} (coleta as 17h em dias uteis).
Garantia de 7 dias.

Guarde este e-mail. O codigo ${trackingCode} e sua chave de acesso ao pedido.

Vivenpro
${SITE_URL}
`;
}

/** Assunto igual no Resend e na Twilio: mesmo pedido, mesma frase. */
export function buildSubject(order: any): string {
  const trackingCode = shipmentId(order).slice(0, 8).toUpperCase();
  if (isSellerOrder(order)) return `📦 Seu pedido ${trackingCode} está a caminho — ConX Rastreio`;
  const offerId = resolveOfferId(order);
  return isKit(order)
    ? `${OFFER_TITLES[offerId] ?? "Item adicional"} confirmado — pedido ${trackingCode}`
    : `Confirmação do pedido ${trackingCode} — Vivenpro`;
}
