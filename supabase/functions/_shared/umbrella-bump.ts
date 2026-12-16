import { normalizeColors, colorsSummary, type ColorId, type PrintId } from "./product-colors.ts";

/** Stable offer identity; old Casa Seca orders keep their original quantity. */
export const LEGACY_UMBRELLA_BUMP_ID = "vivenpro-extra-3-2026-11-27";
export const UMBRELLA_BUMP_ID = "vivenpro-estampas-3-2026-11-27";
export const UMBRELLA_BUMP_UNITS = 3;
export const UMBRELLA_BUMP_CENTS = 3999;
export const UMBRELLA_FLASH_CENTS = 1999;
export const UMBRELLA_BUMP_COLORS: readonly PrintId[] = ["estampa-floral", "estampa-borboletas", "estampa-coracoes"];
/** Second bump: five different prints, never repeating the trio's prints. */
export const UMBRELLA5_BUMP_ID = "vivenpro-estampas-5-2026-12-11";
export const UMBRELLA5_BUMP_UNITS = 5;
export const UMBRELLA5_BUMP_CENTS = 4999;
export const UMBRELLA5_FLASH_CENTS = 2999;
export const UMBRELLA5_BUMP_COLORS: readonly PrintId[] = ["estampa-gatinhos", "estampa-frutas", "estampa-arco-iris", "estampa-estrelas", "estampa-folhagem"];
/** Previous composition remains readable for already persisted purchases. */
const LEGACY_FIVE_COLORS: readonly PrintId[] = ["estampa-listras", "estampa-bolinhas", "estampa-xadrez", "estampa-estrelas", "estampa-folhagem"];
const LEGACY_COLORS: readonly ColorId[] = ["preto", "rosa-claro", "azul-claro"];
export const BASE_OFFER_UNITS: Record<string, number> = { single: 1, duo: 2, trio: 3, mega: 5 };

export type FlashKitId = "trio" | "five";

/** Only the trio is offered in flash; keep the third argument for existing callers. */
export function flashKitsFor(enabled: boolean, trioAdded: boolean, _fiveAdded: boolean): FlashKitId[] {
  return enabled && !trioAdded ? ["trio"] : [];
}

export function shouldShowKitFlash(enabled: boolean, alreadyAdded: boolean): boolean {
  return enabled && !alreadyAdded;
}

export interface UmbrellaBumpOrder {
  offer_type?: string | null;
  quantity?: number | null;
  colors?: unknown;
  upsell_kit?: boolean | null;
  upsell_bottle?: boolean | null;
  upsell_kit_flash?: boolean | null;
  upsell_kit5?: boolean | null;
  upsell_kit5_flash?: boolean | null;
  upsell_clarinha?: boolean | null;
  upsell_spray?: boolean | null;
  brush_cents?: number | null;
  amount_cents?: number | null;
}

const ALLOWED_SHIPPING = [0, 399, 1290];
const BASE_PRICES: Record<string, number> = { single: 1999, duo: 2999, trio: 3999, mega: 4999 };

/** The five-print kit is always the last five colors; detected without needing the column selected. */
export function hasFiveBump(order: UmbrellaBumpOrder): boolean {
  if (order.upsell_kit5 === false) return false;
  const colors = order.colors;
  if (!Array.isArray(colors) || colors.length < UMBRELLA5_BUMP_UNITS) return false;
  const tail = colors.slice(-UMBRELLA5_BUMP_UNITS);
  return [UMBRELLA5_BUMP_COLORS, LEGACY_FIVE_COLORS].some(prints => prints.every((print, i) => tail[i] === print));
}

function otherExtrasCents(order: UmbrellaBumpOrder): number {
  return (order.upsell_bottle ? 1499 : 0) + (order.upsell_clarinha ? 1999 : 0) +
    (order.upsell_spray ? 1999 : 0) + (Number(order.brush_cents) || 0);
}

/** Resolve both printed kits' charged prices from the persisted total, never from today's price. */
function resolveKitPrices(order: UmbrellaBumpOrder): { trio: number; five: number } {
  const five = hasFiveBump(order);
  const fiveCandidates = !five ? [0]
    : typeof order.upsell_kit5_flash === "boolean" ? [order.upsell_kit5_flash ? UMBRELLA5_FLASH_CENTS : UMBRELLA5_BUMP_CENTS]
    : [UMBRELLA5_BUMP_CENTS, UMBRELLA5_FLASH_CENTS];
  const trioCandidates = !order.upsell_kit ? [0]
    : order.upsell_kit_flash ? [UMBRELLA_FLASH_CENTS]
    : hasPrintedBump(order) ? [UMBRELLA_BUMP_CENTS, 2999] : [2999];
  const base = BASE_PRICES[order.offer_type ?? ""];
  if (base && Number.isInteger(order.amount_cents)) {
    for (const t of trioCandidates) for (const f of fiveCandidates) {
      if (ALLOWED_SHIPPING.includes(Number(order.amount_cents) - base - otherExtrasCents(order) - t - f)) return { trio: t, five: f };
    }
  }
  // Unknown historical totals must not be relabeled as today's higher price.
  return { trio: order.upsell_kit ? (order.upsell_kit_flash ? UMBRELLA_FLASH_CENTS : 2999) : 0, five: fiveCandidates[0] };
}

/** Recover the charged printed-trio price from the persisted total, not today's price. */
export function umbrellaBumpPriceCents(order: UmbrellaBumpOrder): number {
  return resolveKitPrices(order).trio;
}

/** Charged price of the five-print kit (0 when absent). */
export function umbrella5PriceCents(order: UmbrellaBumpOrder): number {
  return resolveKitPrices(order).five;
}

export function fiveOrderLabel(order?: UmbrellaBumpOrder): string {
  const prints = order && hasFiveBump(order) && Array.isArray(order.colors)
    ? order.colors.slice(-UMBRELLA5_BUMP_UNITS) : UMBRELLA5_BUMP_COLORS;
  return `+ 5 guarda-chuvas Vivenpro (${colorsSummary(prints)})`;
}

/** Identify the new offer structurally, without relabeling historical purchases. */
export function hasUmbrellaBump(order: UmbrellaBumpOrder): boolean {
  const base = BASE_OFFER_UNITS[order.offer_type ?? ""];
  const five = hasFiveBump(order) ? UMBRELLA5_BUMP_UNITS : 0;
  return Boolean(order.upsell_kit && base && order.quantity === base + UMBRELLA_BUMP_UNITS + five);
}

export function orderBaseUnits(order: UmbrellaBumpOrder): number {
  const total = Math.max(1, Number(order.quantity) || 1);
  return Math.max(1, total - (hasUmbrellaBump(order) ? UMBRELLA_BUMP_UNITS : 0) - (hasFiveBump(order) ? UMBRELLA5_BUMP_UNITS : 0) - (order.upsell_bottle ? 1 : 0));
}

export function baseOrderColors(order: UmbrellaBumpOrder): unknown {
  return Array.isArray(order.colors) ? order.colors.slice(0, orderBaseUnits(order)) : [];
}

/** Extra colors are fixed, distinct and match the product photo. */
export function umbrellaOrderColors(input: unknown, baseUnits: number, withExtra: boolean, offerId = UMBRELLA_BUMP_ID, withFive = false): (ColorId | PrintId)[] {
  const base = normalizeColors(input, baseUnits);
  const trio = withExtra ? (offerId === LEGACY_UMBRELLA_BUMP_ID ? LEGACY_COLORS : UMBRELLA_BUMP_COLORS) : [];
  return [...base, ...trio, ...(withFive ? UMBRELLA5_BUMP_COLORS : [])];
}

export function hasPrintedBump(order: UmbrellaBumpOrder): boolean {
  const colors = order.colors;
  return hasUmbrellaBump(order) && Array.isArray(colors) &&
    UMBRELLA_BUMP_COLORS.every((print, i) => colors[orderBaseUnits(order) + i] === print);
}

export function kitOrderLabel(order: UmbrellaBumpOrder): string {
  return hasUmbrellaBump(order)
    ? `+ 3 guarda-chuvas Vivenpro (${colorsSummary(Array.isArray(order.colors) ? order.colors.slice(orderBaseUnits(order), orderBaseUnits(order) + UMBRELLA_BUMP_UNITS) : LEGACY_COLORS)})`
    : "+ Kit Casa Seca";
}