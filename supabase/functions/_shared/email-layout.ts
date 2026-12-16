import { SITE_URL, OFFER_IMAGES, resolveOfferId, shipmentItems, sellerItems } from "./shipping-brand.ts";
import { EMAIL_BRAND } from "./email-sender.ts";
import { emailTheme as t } from "./email-theme.ts";
export { emailTheme } from "./email-theme.ts";

export const escapeEmail = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
export interface EmailAction { label: string; url: string }
export interface EmailLayoutOptions {
  title: string; eyebrow: string; preview: string; code: string;
  body: string; trackingUrl: string; refundUrl: string;
  primaryAction?: EmailAction; refundLabel?: string;
  tone?: "success" | "info" | "warning" | "refund";
}
export function emailOrderLinks(id: string, accessToken?: string | null, trackingCode?: string) {
  const code = id.slice(0, 8).toUpperCase();
  const token = accessToken ? `?t=${encodeURIComponent(accessToken)}` : "";
  return { code, tracking: `${SITE_URL}/rastreio/${trackingCode || code}`, refund: `${SITE_URL}/reembolso/${code}${token}`, payment: `${SITE_URL}/pix/${id}${token}`, order: `${SITE_URL}/obrigado/${id}${token}` };
}
export function emailParagraph(content: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.8;color:${t.muted};">${content}</p>`;
}
export function emailNotice(title: string, content: string, tone: "info" | "warning" | "refund" = "info"): string {
  const background = tone === "warning" ? t.warningSoft : tone === "refund" ? t.secondarySoft : t.accentSoft;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background:${background};border-radius:8px;"><tr><td style="padding:20px;"><p style="margin:0 0 7px;font-size:14px;font-weight:700;color:${t.foreground};">${escapeEmail(title)}</p><div style="font-size:14px;line-height:1.8;color:${t.muted};">${content}</div></td></tr></table>`;
}
export function emailProduct(order: Record<string, unknown>, exactItems?: string[]): string {
  const items = exactItems ?? shipmentItems(order);
  const amount = (Number(order.amount_cents ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const image = sellerItems(order).find((i) => i.image_url)?.image_url ?? OFFER_IMAGES[resolveOfferId(order)] ?? OFFER_IMAGES.single;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;border-top:1px solid ${t.border};border-bottom:1px solid ${t.border};"><tr><td style="padding:22px 0;"><p style="margin:0 0 16px;font-size:12px;font-weight:700;color:${t.muted};">RESUMO DA SUA COMPRA</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td class="product-photo" width="124" valign="top" style="padding-right:20px;"><img src="${escapeEmail(image)}" alt="Guarda-chuva dobrável ${EMAIL_BRAND}" width="104" style="display:block;width:104px;max-width:100%;height:auto;border-radius:8px;"></td><td valign="top"><div style="font-size:14px;line-height:1.7;color:${t.foreground};">${items.map((item, i) => `<p style="margin:0 0 8px;${i === 0 ? "font-weight:700;" : ""}">${escapeEmail(item)}</p>`).join("")}</div><p style="margin:12px 0 0;font-size:12px;color:${t.muted};">Total do pedido</p><p style="margin:3px 0 0;font-size:24px;line-height:1.4;font-weight:800;color:${t.foreground};">${escapeEmail(amount)}</p></td></tr></table></td></tr></table>`;
}
function button(action: EmailAction, secondary = false): string {
  const background = secondary ? t.secondarySoft : t.primary;
  const foreground = secondary ? t.foreground : t.primaryForeground;
  // Table-cell backgrounds remain usable in Outlook even without rounded corners.
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 12px;"><tr><td align="center" bgcolor="${background}" style="background:${background};border:1px solid ${secondary ? t.secondary : t.primary};border-radius:8px;mso-padding-alt:16px 20px;"><a href="${escapeEmail(action.url)}" target="_blank" rel="noopener noreferrer" style="display:block;padding:16px 20px;color:${foreground};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;font-weight:700;text-align:center;text-decoration:none;">${escapeEmail(action.label)}</a></td></tr></table>`;
}
export function emailLayout(options: EmailLayoutOptions): string {
  const tone = options.tone ?? "info";
  const badgeColor = tone === "success" ? t.success : tone === "warning" ? t.warning : t.foreground;
  const badgeBackground = tone === "success" ? t.successSoft : tone === "warning" ? t.warningSoft : tone === "refund" ? t.secondarySoft : t.accentSoft;
  const symbol = tone === "success" ? "✓" : tone === "warning" ? "!" : tone === "refund" ? "↩" : "→";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeEmail(options.title)} — ${EMAIL_BRAND}</title><style>@media only screen and (max-width:620px){.email-pad{padding-left:20px!important;padding-right:20px!important}.email-heading{font-size:26px!important}.product-photo{width:88px!important;padding-right:12px!important}.product-photo img{width:76px!important}.email-wrap{padding:16px 8px!important}}</style></head>
<body style="margin:0;padding:0;background:${t.background};font-family:'Manrope',Arial,Helvetica,sans-serif;color:${t.foreground};-webkit-text-size-adjust:100%;"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeEmail(options.preview)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${t.background}"><tr><td class="email-wrap" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${t.surface};border:1px solid ${t.border};border-radius:8px;overflow:hidden;">
<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="65%" height="6" bgcolor="${t.primary}"></td><td width="20%" height="6" bgcolor="${t.accent}"></td><td width="15%" height="6" bgcolor="${t.secondary}"></td></tr></table></td></tr>
<tr><td class="email-pad" style="padding:28px 36px;border-bottom:1px solid ${t.border};"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td><a href="${escapeEmail(SITE_URL)}" style="color:${t.foreground};text-decoration:none;font-family:'Sora',Arial,Helvetica,sans-serif;font-size:28px;font-weight:800;line-height:1.3;">${EMAIL_BRAND}<span style="color:${t.primary};">.</span></a><p style="margin:5px 0 0;font-size:11px;color:${t.muted};">GUARDA-CHUVA DOBRÁVEL</p></td><td align="right" valign="middle" style="font-size:12px;color:${t.muted};">PEDIDO<br><strong style="font-size:14px;color:${t.foreground};">${escapeEmail(options.code)}</strong></td></tr></table></td></tr>
<tr><td class="email-pad" style="padding:32px 36px 12px;"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="padding:7px 12px;background:${badgeBackground};border-radius:6px;color:${badgeColor};font-size:12px;font-weight:700;">${symbol} &nbsp;${escapeEmail(options.eyebrow)}</td></tr></table><h1 class="email-heading" style="margin:18px 0 14px;font-family:'Sora',Arial,Helvetica,sans-serif;font-size:32px;line-height:1.3;font-weight:800;color:${t.foreground};">${escapeEmail(options.title)}</h1></td></tr>
<tr><td class="email-pad" style="padding:0 36px 8px;font-size:15px;line-height:1.8;color:${t.muted};">${options.body}</td></tr>
<tr><td class="email-pad" style="padding:8px 36px 24px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;background:${t.primarySoft};border-radius:8px;"><tr><td align="center" style="padding:16px;"><p style="margin:0;font-size:11px;font-weight:700;color:${t.muted};">CÓDIGO DE RASTREIO DO SEU PEDIDO</p><p style="margin:5px 0 0;font-family:Consolas,monospace;font-size:26px;font-weight:700;color:${t.foreground};">${escapeEmail(options.code)}</p></td></tr></table>
${options.primaryAction ? button(options.primaryAction) : ""}${button({ label: "Rastrear meu pedido", url: options.trackingUrl })}${button({ label: options.refundLabel ?? "Solicitar cancelamento ou reembolso", url: options.refundUrl }, true)}
<p style="margin:12px 0 0;font-size:12px;line-height:1.7;text-align:center;color:${t.muted};">Seu pedido e suas atualizações, sempre no site da ${EMAIL_BRAND}.</p></td></tr>
<tr><td class="email-pad" style="padding:22px 36px;background:${t.background};border-top:1px solid ${t.border};text-align:center;"><p style="margin:0 0 8px;color:${t.foreground};font-size:14px;font-weight:700;">${EMAIL_BRAND} · Rastreio de entregas</p><p style="margin:0;font-size:12px;line-height:1.8;color:${t.muted};">Este e-mail se refere ao pedido ${escapeEmail(options.code)}.<br><a href="${escapeEmail(SITE_URL)}" style="color:${t.primary};text-decoration:underline;">${escapeEmail(SITE_URL.replace(/^https?:\/\//, ""))}</a></p></td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}
