// Monta o bloco `custom_data` do evento Purchase enviado ao Meta CAPI.
//
// Regras importantes:
//  - O `value` é SEMPRE líquido (bruto − 5% − R$ 1,69) para refletir ROI real.
//  - Quando o pedido inclui o frasco extra (order bump), o item extra vai como
//    uma linha SEPARADA em `contents`, com o SKU próprio, para que o Meta
//    aprenda quais criativos/públicos geram ticket maior.
//  - `num_items` conta todas as unidades (combo + frasco extra).
import { hasUmbrellaBump, hasPrintedBump, UMBRELLA_BUMP_ID, LEGACY_UMBRELLA_BUMP_ID, umbrellaBumpPriceCents, hasFiveBump, umbrella5PriceCents, UMBRELLA5_BUMP_ID, UMBRELLA5_BUMP_UNITS } from "./umbrella-bump.ts";
import { netValueFromCents } from "./net-value.ts";

export const UPSELL_SKU = "item-extra";
export const UPSELL_PRICE_CENTS = 1499;
export const KIT_SKU = "kit-complementar";
export const BRUSH_SKU = "escova-lingual";
export const SPRAY_SKU = "oferta-complementar";
export const SPRAY_PRICE_CENTS = 1999;

export interface PurchaseOrderLike {
  id: string;
  offer_type: string | null;
  quantity: number | null;
  colors?: unknown;
  amount_cents: number | null;
  upsell_bottle?: boolean | null;
  upsell_clarinha?: boolean | null;
  upsell_kit?: boolean | null;
  upsell_kit_flash?: boolean | null;
  upsell_spray?: boolean | null;
  brush_units?: number | null;
  brush_cents?: number | null;
}

export interface PurchaseCustomData {
  currency: "BRL";
  value: number;
  content_type: "product";
  content_ids: string[];
  contents: Array<{ id: string; quantity: number; item_price: number }>;
  num_items: number;
  order_id: string;
  /** Sinais extras de qualidade/segmentação do order bump. */
  has_upsell: boolean;
  has_clarinha: boolean;
  gross_value: number;
}

export function buildPurchaseCustomData(order: PurchaseOrderLike): PurchaseCustomData {
  const grossCents = Number(order.amount_cents) || 0;
  const netTotal = netValueFromCents(grossCents);
  const hasUpsell = Boolean(order.upsell_bottle);
  const offerId = order.offer_type || "single";

  // Quantidade total informada já inclui o frasco extra (create-order soma +1).
  const totalQty = Math.max(1, Number(order.quantity) || 1);
  const umbrellaExtra = hasUmbrellaBump(order);
  const baseQty = Math.max(1, totalQty - (hasUpsell ? 1 : 0) - (umbrellaExtra ? 3 : 0) - (hasFiveBump(order) ? UMBRELLA5_BUMP_UNITS : 0));

  // Rateia o líquido proporcionalmente ao peso bruto de cada linha, para que a
  // soma de (item_price × quantity) feche com o `value` enviado.
  const share = (cents: number, on: boolean) =>
    on && grossCents > 0 ? Math.min(1, cents / grossCents) : 0;
  const hasKit = Boolean(order.upsell_kit);
  const kitCents = umbrellaBumpPriceCents(order);
  const hasFive = hasFiveBump(order);
  const netFive = Number((netTotal * share(umbrella5PriceCents(order), hasFive)).toFixed(2));
  const hasSpray = Boolean(order.upsell_spray);
  const netUpsell = Number((netTotal * share(UPSELL_PRICE_CENTS, hasUpsell)).toFixed(2));
  const netKit = Number((netTotal * share(kitCents, hasKit)).toFixed(2));
  const netSpray = Number((netTotal * share(SPRAY_PRICE_CENTS, hasSpray)).toFixed(2));
  const brushUnits = Math.max(0, Number(order.brush_units) || 0);
  const netBrush = Number((netTotal * share(Number(order.brush_cents) || 0, brushUnits > 0)).toFixed(2));
  const netBase = Number(Math.max(0, netTotal - netUpsell - netKit - netFive - netSpray - netBrush).toFixed(2));

  const contents: PurchaseCustomData["contents"] = [
    { id: offerId, quantity: baseQty, item_price: Number((netBase / baseQty).toFixed(2)) },
  ];
  const contentIds = [offerId];

  if (hasUpsell) {
    contents.push({ id: UPSELL_SKU, quantity: 1, item_price: netUpsell });
    contentIds.push(UPSELL_SKU);
  }

  if (hasKit) {
    const sku = umbrellaExtra ? (hasPrintedBump(order) ? UMBRELLA_BUMP_ID : LEGACY_UMBRELLA_BUMP_ID) : KIT_SKU;
    const units = umbrellaExtra ? 3 : 1;
    contents.push({ id: sku, quantity: units, item_price: Number((netKit / units).toFixed(2)) });
    contentIds.push(sku);
  }

  if (hasFive) {
    contents.push({ id: UMBRELLA5_BUMP_ID, quantity: UMBRELLA5_BUMP_UNITS, item_price: Number((netFive / UMBRELLA5_BUMP_UNITS).toFixed(2)) });
    contentIds.push(UMBRELLA5_BUMP_ID);
  }

  if (hasSpray) {
    contents.push({ id: SPRAY_SKU, quantity: 1, item_price: netSpray });
    contentIds.push(SPRAY_SKU);
  }

  if (brushUnits > 0) {
    contents.push({ id: BRUSH_SKU, quantity: brushUnits, item_price: Number((netBrush / brushUnits).toFixed(2)) });
    contentIds.push(BRUSH_SKU);
  }

  return {
    currency: "BRL",
    value: netTotal,
    content_type: "product",
    content_ids: contentIds,
    contents,
    num_items: baseQty + (hasUpsell ? 1 : 0) + (hasKit ? 3 : 0) + (hasFive ? UMBRELLA5_BUMP_UNITS : 0) + (hasSpray ? 1 : 0) + brushUnits,
    order_id: order.id,
    has_upsell: hasUpsell,
    has_clarinha: false,
    gross_value: Number((grossCents / 100).toFixed(2)),
  };
}
