import { SITE_URL, OFFER_IMAGES, resolveOfferId, shipmentItems, sellerItems } from "./shipping-brand.ts";
import { EMAIL_BRAND, REPLY_TO } from "./email-sender.ts";
import { emailTheme as t } from "./email-theme.ts";
export { emailTheme } from "./email-theme.ts";

/**
 * Layout único de todos os e-mails da ConX Rastreio (confirmação, etapas do
 * rastreio e reembolso). HTML em tabelas e estilos inline para funcionar no
 * Gmail, Outlook e Apple Mail; imagens em JPG/PNG absolutas no domínio do site.
 */

export const escapeEmail = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
export interface EmailAction { label: string; url: string }
export interface EmailLayoutOptions {
  title: string; eyebrow: string; preview: string; code: string;
  body: string; trackingUrl: string; refundUrl: string;
  primaryAction?: EmailAction; refundLabel?: string;
  tone?: "success" | "info" | "warning" | "refund";
}

const FONT = "'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "'Sora','Inter','Segoe UI',Helvetica,Arial,sans-serif";
const LOGO_URL = `${SITE_URL}/email/conx-logo.png`;
const HERO_URL = `${SITE_URL}/email/conx-hero.jpg`;
const brl = (cents: number): string => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function emailOrderLinks(id: string, accessToken?: string | null, trackingCode?: string) {
  const code = id.slice(0, 8).toUpperCase();
  const token = accessToken ? `?t=${encodeURIComponent(accessToken)}` : "";
  return { code, tracking: `${SITE_URL}/rastreio/${trackingCode || code}`, refund: `${SITE_URL}/reembolso/${code}${token}`, payment: `${SITE_URL}/pix/${id}${token}`, order: `${SITE_URL}/obrigado/${id}${token}` };
}

export function emailParagraph(content: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:1.75;color:${t.muted};">${content}</p>`;
}

export function emailNotice(title: string, content: string, tone: "info" | "warning" | "refund" = "info"): string {
  const background = tone === "warning" ? t.warningSoft : tone === "refund" ? t.secondarySoft : t.surfaceAlt;
  const bar = tone === "warning" ? t.warning : tone === "refund" ? t.secondaryStrong : t.primary;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;"><tr><td width="4" bgcolor="${bar}" style="background:${bar};border-radius:4px 0 0 4px;font-size:0;line-height:0;">&nbsp;</td><td bgcolor="${background}" style="background:${background};border-radius:0 12px 12px 0;padding:16px 18px;"><p style="margin:0 0 6px;font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:.2px;color:${t.foreground};">${escapeEmail(title)}</p><div style="font-family:${FONT};font-size:14px;line-height:1.7;color:${t.muted};">${content}</div></td></tr></table>`;
}

function itemRow(image: string, name: string, quantity: number, unitCents: number | null, description: string | null, last: boolean): string {
  const lineTotal = unitCents !== null ? brl(unitCents * quantity) : "";
  const unit = unitCents !== null ? ` · ${brl(unitCents)} cada` : "";
  const photo = image
    ? `<img src="${escapeEmail(image)}" alt="${escapeEmail(name)}" width="72" height="72" style="display:block;width:72px;height:72px;object-fit:cover;border-radius:12px;border:1px solid ${t.border};">`
    : `<div style="width:72px;height:72px;border-radius:12px;background:${t.primarySoft};"></div>`;
  return `<tr><td class="item-photo" width="88" valign="top" style="padding:16px 16px 16px 0;${last ? "" : `border-bottom:1px solid ${t.border};`}">${photo}</td>
<td valign="top" style="padding:16px 0;${last ? "" : `border-bottom:1px solid ${t.border};`}"><p style="margin:0 0 4px;font-family:${FONT};font-size:15px;line-height:1.45;font-weight:700;color:${t.foreground};">${escapeEmail(name)}</p>${description ? `<p style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.5;color:${t.muted};">${escapeEmail(description)}</p>` : ""}<p style="margin:0;font-family:${FONT};font-size:13px;color:${t.muted};">Quantidade: <strong style="color:${t.foreground};">${quantity}</strong>${escapeEmail(unit)}</p></td>
<td valign="top" align="right" style="padding:16px 0 16px 12px;white-space:nowrap;font-family:${FONT};font-size:15px;font-weight:700;color:${t.foreground};${last ? "" : `border-bottom:1px solid ${t.border};`}">${escapeEmail(lineTotal)}</td></tr>`;
}

/** Cartão do pedido: foto, nome, quantidade, valor de cada produto e o total. */
export function emailProduct(order: Record<string, unknown>, exactItems?: string[]): string {
  const total = brl(Number(order.amount_cents ?? 0));
  const seller = exactItems ? [] : sellerItems(order);
  let rows: string;
  if (seller.length) {
    rows = seller.map((item, i) => itemRow(item.image_url, item.name, item.quantity, item.amount_cents, item.description, i === seller.length - 1)).join("");
  } else {
    const items = exactItems ?? shipmentItems(order);
    const image = OFFER_IMAGES[resolveOfferId(order)] ?? OFFER_IMAGES.single;
    const qty = Number(order.quantity ?? 1) || 1;
    rows = itemRow(image, items[0] ?? "Seu pedido", qty, null, items.slice(1).join(" · ") || null, true);
  }
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;border:1px solid ${t.border};border-radius:16px;"><tr><td style="padding:6px 20px 0;">
<p style="margin:14px 0 0;font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;color:${t.primary};">RESUMO DO PEDIDO</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table></td></tr>
<tr><td bgcolor="${t.surfaceAlt}" style="background:${t.surfaceAlt};border-top:1px solid ${t.border};border-radius:0 0 16px 16px;padding:16px 20px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font-family:${FONT};font-size:14px;font-weight:600;color:${t.muted};">Total do pedido</td><td align="right" style="font-family:${DISPLAY};font-size:22px;font-weight:800;color:${t.foreground};">${escapeEmail(total)}</td></tr></table></td></tr></table>`;
}

function button(action: EmailAction, kind: "primary" | "outline"): string {
  const primary = kind === "primary";
  const bg = primary ? t.primary : t.surface;
  const fg = primary ? t.primaryForeground : t.navy;
  const border = primary ? t.primary : t.navy;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="${bg}" style="background:${bg};border:2px solid ${border};border-radius:12px;mso-padding-alt:14px 12px;"><a href="${escapeEmail(action.url)}" target="_blank" rel="noopener noreferrer" style="display:block;padding:14px 12px;font-family:${FONT};font-size:15px;line-height:1.3;font-weight:700;color:${fg};text-align:center;text-decoration:none;">${escapeEmail(action.label)}</a></td></tr></table>`;
}

/** Rastrear e Reembolso sempre lado a lado, inclusive no celular. */
function actionRow(tracking: EmailAction, refund: EmailAction): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td class="btn-col" width="50%" valign="top" style="padding:0 6px 0 0;">${button(tracking, "primary")}</td>
<td class="btn-col btn-col-2" width="50%" valign="top" style="padding:0 0 0 6px;">${button(refund, "outline")}</td>
</tr></table>`;
}

export function emailLayout(options: EmailLayoutOptions): string {
  const tone = options.tone ?? "info";
  const badgeColor = tone === "success" ? t.success : tone === "warning" ? t.warning : tone === "refund" ? t.secondaryStrong : t.primary;
  const badgeBackground = tone === "success" ? t.successSoft : tone === "warning" ? t.warningSoft : tone === "refund" ? t.secondarySoft : t.primarySoft;
  const symbol = tone === "success" ? "✓" : tone === "warning" ? "!" : tone === "refund" ? "↩" : "➜";
  const tracking = { label: "📦  Rastrear pedido", url: options.trackingUrl };
  const refund = { label: options.refundLabel ?? "↩  Reembolso", url: options.refundUrl };
  const site = SITE_URL.replace(/^https?:\/\//, "");
  return `<!doctype html><html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${escapeEmail(options.title)} — ${EMAIL_BRAND}</title>
<style>
body{margin:0!important;padding:0!important}a{text-decoration:none}
@media only screen and (max-width:620px){
.wrap{padding:0!important}.card{border-radius:0!important;border-left:0!important;border-right:0!important}
.pad{padding-left:20px!important;padding-right:20px!important}.title{font-size:25px!important}
.btn-col a{font-size:14px!important;padding:13px 6px!important}
.item-photo{width:72px!important;padding-right:12px!important}.hero img{height:auto!important}
.code{font-size:24px!important;letter-spacing:4px!important}
}
</style></head>
<body style="margin:0;padding:0;background:${t.background};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeEmail(options.preview)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${t.background}" style="background:${t.background};"><tr><td class="wrap" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table class="card" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${t.surface};border:1px solid ${t.border};border-radius:20px;overflow:hidden;">

<tr><td bgcolor="${t.navy}" style="background:${t.navy};padding:20px 28px;" class="pad"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td valign="middle"><a href="${escapeEmail(SITE_URL)}" target="_blank" style="text-decoration:none;"><table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td valign="middle" style="padding-right:10px;"><img src="${escapeEmail(LOGO_URL)}" alt="" width="36" height="36" style="display:block;width:36px;height:36px;"></td>
<td valign="middle"><span style="font-family:${DISPLAY};font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-.3px;">ConX</span><span style="font-family:${DISPLAY};font-size:22px;font-weight:600;color:${t.accent};"> Rastreio</span><br><span style="font-family:${FONT};font-size:10px;font-weight:600;letter-spacing:1.6px;color:#9fb3e8;">BRASIL EXPRESS</span></td>
</tr></table></a></td>
<td align="right" valign="middle" style="font-family:${FONT};font-size:10px;font-weight:600;letter-spacing:1.4px;color:#9fb3e8;">PEDIDO<br><span style="font-family:Consolas,'SF Mono',Menlo,monospace;font-size:16px;font-weight:700;letter-spacing:1px;color:#ffffff;">${escapeEmail(options.code)}</span></td>
</tr></table></td></tr>

<tr><td class="hero" style="font-size:0;line-height:0;"><a href="${escapeEmail(options.trackingUrl)}" target="_blank"><img src="${escapeEmail(HERO_URL)}" alt="Caminhão ConX Brasil Express" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></a></td></tr>

<tr><td class="pad" style="padding:32px 36px 4px;">
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="${badgeBackground}" style="background:${badgeBackground};border-radius:999px;padding:7px 14px;font-family:${FONT};font-size:12px;font-weight:700;color:${badgeColor};">${symbol}&nbsp; ${escapeEmail(options.eyebrow)}</td></tr></table>
<h1 class="title" style="margin:16px 0 12px;font-family:${DISPLAY};font-size:30px;line-height:1.2;font-weight:800;letter-spacing:-.5px;color:${t.foreground};">${escapeEmail(options.title)}</h1>
</td></tr>

<tr><td class="pad" style="padding:0 36px;font-family:${FONT};font-size:15px;line-height:1.75;color:${t.muted};">${options.body}</td></tr>

<tr><td class="pad" style="padding:8px 36px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;border:2px dashed ${t.primaryBorder};border-radius:16px;" bgcolor="${t.primarySoft}"><tr><td align="center" style="padding:18px 16px;background:${t.primarySoft};border-radius:14px;">
<p style="margin:0;font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.4px;color:${t.primary};">CÓDIGO DE RASTREIO</p>
<p class="code" style="margin:6px 0 0;font-family:Consolas,'SF Mono',Menlo,monospace;font-size:30px;font-weight:700;letter-spacing:6px;color:${t.navy};">${escapeEmail(options.code)}</p>
</td></tr></table>
${options.primaryAction ? `<div style="margin:0 0 12px;">${button(options.primaryAction, "primary")}</div>` : ""}
${actionRow(tracking, refund)}
<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.6;text-align:center;color:${t.muted};">Os botões já abrem o seu pedido, com o código preenchido.</p>
</td></tr>

<tr><td class="pad" style="padding:20px 36px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td width="33%" align="center" valign="top" style="padding:0 4px;font-family:${FONT};font-size:12px;line-height:1.5;color:${t.muted};"><span style="font-size:18px;">🔒</span><br><strong style="color:${t.foreground};">Consulta segura</strong><br>CPF sempre mascarado</td>
<td width="33%" align="center" valign="top" style="padding:0 4px;font-family:${FONT};font-size:12px;line-height:1.5;color:${t.muted};"><span style="font-size:18px;">🚚</span><br><strong style="color:${t.foreground};">Avisos por etapa</strong><br>Da coleta à entrega</td>
<td width="33%" align="center" valign="top" style="padding:0 4px;font-family:${FONT};font-size:12px;line-height:1.5;color:${t.muted};"><span style="font-size:18px;">↩️</span><br><strong style="color:${t.foreground};">Reembolso simples</strong><br>Direto pelo site</td>
</tr></table></td></tr>

<tr><td bgcolor="${t.navy}" class="pad" style="background:${t.navy};padding:24px 36px;text-align:center;">
<p style="margin:0 0 6px;font-family:${DISPLAY};font-size:15px;font-weight:700;color:#ffffff;">ConX Rastreio · ${EMAIL_BRAND}</p>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.8;color:#9fb3e8;">Este e-mail se refere ao pedido <strong style="color:#ffffff;">${escapeEmail(options.code)}</strong>.<br>
<a href="${escapeEmail(SITE_URL)}" target="_blank" style="color:#ffffff;text-decoration:underline;">${escapeEmail(site)}</a> &nbsp;·&nbsp; <a href="mailto:${escapeEmail(REPLY_TO)}" style="color:#ffffff;text-decoration:underline;">${escapeEmail(REPLY_TO)}</a></p>
</td></tr>

</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
