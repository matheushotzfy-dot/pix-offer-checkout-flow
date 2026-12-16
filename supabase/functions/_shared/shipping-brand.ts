import { hasFiveBump, fiveOrderLabel, orderBaseUnits, baseOrderColors, kitOrderLabel, type UmbrellaBumpOrder } from "./umbrella-bump.ts";
import { colorsSummary } from "./product-colors.ts";
export { colorsSummary } from "./product-colors.ts";
declare const Deno: { env: { get(name: string): string | undefined } };

// Fonte única de verdade para domínio, imagens e títulos das ofertas nos e-mails.
// Antes cada função tinha suas próprias constantes — e todas apontavam para um
// domínio de outro projeto (links quebrados e imagens que não carregavam).

/**
 * Domínio público da loja. Configure o segredo `PUBLIC_SITE_URL` com o domínio
 * publicado (ex.: https://minhaloja.com.br); enquanto não existir, usamos o
 * endereço do projeto. Sem barra no final.
 */
const PROJECT_FALLBACK_URL = "https://id-preview--7fe42ec0-c721-448f-bb1f-45a008106ccf.lovable.app";
/** Só aceita o endereço configurado quando é um https válido; um valor vazio ou de exemplo cai no endereço do projeto. */
export function resolveSiteUrl(configured: string | undefined | null): string {
  const value = (configured ?? "").trim().replace(/\/+$/, "");
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname.includes(".")) return value;
  } catch { /* valor inválido: usa o endereço do projeto */ }
  return PROJECT_FALLBACK_URL;
}
export const SITE_URL = resolveSiteUrl(Deno.env.get("PUBLIC_SITE_URL"));

/** Imagens hospedadas em /public/email/*.jpg — JPG por compatibilidade com Outlook/Gmail. */
export const OFFER_IMAGES: Record<string, string> = {
  single: `${SITE_URL}/email/kit-1.jpg`,
  duo: `${SITE_URL}/email/kit-2.jpg`,
  trio: `${SITE_URL}/email/kit-3.jpg`,
  mega: `${SITE_URL}/email/kit-5.jpg`,
  kit: `${SITE_URL}/email/kit-5.jpg`,
  bottle: `${SITE_URL}/email/kit-1.jpg`,
  kit_cronograma: `${SITE_URL}/email/kit-5.jpg`,
  "kit-ritual": `${SITE_URL}/email/kit-3.jpg`,
  spray: `${SITE_URL}/email/kit-1.jpg`,
};

export const OFFER_TITLES: Record<string, string> = {
  single: "Vivenpro · 1 guarda-chuva dobrável",
  duo: "Vivenpro · 2 guarda-chuvas dobráveis",
  trio: "Vivenpro · 3 guarda-chuvas dobráveis",
  mega: "Vivenpro · 5 guarda-chuvas dobráveis",
  kit: "Kit Casa Seca",
  spray: "Oferta complementar",
};

/** Cada oferta é N guarda-chuvas (1, 2, 3 ou 5); a quantidade é o último recurso. */
export const OFFER_BY_QUANTITY: Record<number, string> = { 1: "single", 2: "duo", 3: "trio", 4: "mega", 5: "mega" };
export const OFFER_PRICE_CENTS: Record<string, number> = { single: 1999, duo: 2999, trio: 3999, mega: 4999 };

export const UPSELL_BOTTLE_LABEL = "+ Item extra";
export const UPSELL_CLARINHA_LABEL = "+ Item legado não ofertado";
export const UPSELL_KIT_LABEL = "+ Kit Casa Seca";
export const UPSELL_SPRAY_LABEL = "+ Oferta complementar";
export const POSTSELL_KIT_LABEL = UPSELL_KIT_LABEL;
export const POSTSELL_SPRAY_LABEL = UPSELL_SPRAY_LABEL;

/** Itens históricos preservados apenas para reconstrução de pedidos antigos. */
export const KIT_CRONOGRAMA_ITEMS = ["Item legado não ofertado"];

/** Quantidade do combo escolhido (a coluna quantity já inclui o frasco do order bump). */
export function baseQuantity(order: { quantity?: number | null; upsell_bottle?: boolean | null }): number {
  return orderBaseUnits(order as UmbrellaBumpOrder);
}

export function isKitOrder(order: { postsell_kit?: boolean | null; offer_type?: string | null }): boolean {
  return order?.postsell_kit === true || String(order?.offer_type || "") === "kit";
}

/** Pedido filho criado pela oferta pós-pagamento (hoje desativada). */
export function isSprayOrder(order: { postsell_spray?: boolean | null; offer_type?: string | null }): boolean {
  return order?.postsell_spray === true || String(order?.offer_type || "") === "spray";
}

/** Resolve o id da oferta com fallbacks defensivos — nunca lança. */
export function resolveOfferId(order: Record<string, unknown>): string {
  if (isSprayOrder(order as never)) return "spray";
  if (isKitOrder(order as never)) return "kit";
  const byType = String((order as { offer_type?: string }).offer_type || "");
  if (OFFER_TITLES[byType]) return byType;
  // Preço antes da quantidade: o valor pago (oferta + frete) identifica a
  // oferta mesmo em pedidos antigos cuja quantidade incluía order bumps.
  const amount = Number((order as { amount_cents?: number }).amount_cents);
  for (const [offerId, price] of Object.entries(OFFER_PRICE_CENTS)) {
    if ([0, 399, 1290].some((shipping) => price + shipping === amount)) return offerId;
  }
  const byQuantity = OFFER_BY_QUANTITY[baseQuantity(order as never)];
  if (byQuantity) return byQuantity;
  return "single";
}

/** "+ N escovas linguais" quando o pedido inclui escova (vazio se não). */
export function brushExtra(order: unknown): string {
  const n = Number((order as { brush_units?: number } | null)?.brush_units ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n === 1 ? "+ 1 escova lingual dupla face" : `+ ${n} escovas linguais dupla face`;
}

/** Foto da escova na quantidade do pedido (e-mails). */
export function brushEmailImage(order: unknown): string {
  const n = Math.min(4, Math.max(1, Number((order as { brush_units?: number } | null)?.brush_units ?? 1)));
  return `${SITE_URL}/email/escova-${n}.jpg`;
}

export interface SellerEmailItem {
  name: string; image_url: string; quantity: number;
  /** Preço de uma unidade, em centavos, quando a loja informou. */
  amount_cents: number | null;
  description: string | null;
}
/** Produtos enviados pelo vendedor (pedidos da plataforma de rastreio); vazio em pedidos antigos. */
export function sellerItems(order: unknown): SellerEmailItem[] {
  const raw = (order as { items?: unknown } | null)?.items;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const i = item as { name?: unknown; image_url?: unknown; quantity?: unknown; amount_cents?: unknown; description?: unknown } | null;
    if (!i || typeof i.name !== "string" || !i.name.trim()) return [];
    const quantity = Number(i.quantity);
    return [{ name: i.name.trim(), image_url: typeof i.image_url === "string" && /^https:\/\//i.test(i.image_url) ? i.image_url : "", quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 1,
      amount_cents: typeof i.amount_cents === "number" && Number.isSafeInteger(i.amount_cents) && i.amount_cents >= 0 ? i.amount_cents : null,
      description: typeof i.description === "string" && i.description.trim() ? i.description.trim().slice(0, 500) : null }];
  });
}

/** Título da oferta + cores escolhidas: "Vivenpro · 2 guarda-chuvas dobráveis (1× Preto, 1× Rosa claro)". */
export function offerTitleWithColors(order: Record<string, unknown>): string {
  const seller = sellerItems(order);
  if (seller.length) return seller.length === 1 ? seller[0].name : `${seller[0].name} e mais ${seller.length - 1} ${seller.length === 2 ? "item" : "itens"}`;
  const title = OFFER_TITLES[resolveOfferId(order)] ?? OFFER_TITLES.single;
  const colors = colorsSummary(baseOrderColors(order));
  return colors ? `${title} (${colors})` : title;
}

/** Itens da remessa em texto (usado nos e-mails) — junta kit + extras comprados. */
export function shipmentItems(order: Record<string, unknown>): string[] {
  const seller = sellerItems(order);
  if (seller.length) return seller.map((i) => `${i.quantity}× ${i.name}${i.amount_cents !== null ? ` — R$ ${(i.amount_cents / 100).toFixed(2).replace(".", ",")} cada` : ""}`);
  const items = [offerTitleWithColors(order)];
  if ((order as { upsell_bottle?: boolean }).upsell_bottle) items.push(UPSELL_BOTTLE_LABEL);
  if ((order as { upsell_clarinha?: boolean }).upsell_clarinha) items.push(UPSELL_CLARINHA_LABEL);
  if ((order as { upsell_kit?: boolean }).upsell_kit) items.push(kitOrderLabel(order));
  if (hasFiveBump(order as UmbrellaBumpOrder)) items.push(fiveOrderLabel(order));
  if ((order as { upsell_spray?: boolean }).upsell_spray) items.push(UPSELL_SPRAY_LABEL);
  if (brushExtra(order)) items.push(brushExtra(order));
  if ((order as { postsell_kit_child?: boolean }).postsell_kit_child) items.push(POSTSELL_KIT_LABEL);
  if ((order as { postsell_spray_child?: boolean }).postsell_spray_child) items.push(POSTSELL_SPRAY_LABEL);
  return items;
}
