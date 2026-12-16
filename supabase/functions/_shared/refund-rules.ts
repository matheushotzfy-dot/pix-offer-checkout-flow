import { hasFiveBump, fiveOrderLabel, baseOrderColors, hasPrintedBump, hasUmbrellaBump, kitOrderLabel, orderBaseUnits, type UmbrellaBumpOrder } from "./umbrella-bump.ts";
import { colorsSummary } from "./product-colors.ts";

export const REFUND_BUSINESS_DAYS = 10;
export const REFUND_TERMS_VERSION = "2026-12-05-v2";
export const REFUND_REASONS = ["arrependimento", "compra_duplicada", "prazo_entrega", "produto_defeituoso", "produto_diferente", "outro"] as const;
export function validRefundQuery(query: string): boolean {
  return /^\d{11}$/.test(query) || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(query) || /^[a-f\d]{8}$/i.test(query) || /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(query);
}
export function validRefundInput(input: { type: string; reason: string; details: string; accepted: boolean }): boolean {
  return ["cancelamento", "reembolso"].includes(input.type) && REFUND_REASONS.some(r => r === input.reason) && input.details.trim().length >= 10 && input.details.trim().length <= 2000 && input.accepted === true;
}
export interface RefundItem { kind: string; offer_id: string; title: string; quantity: number; colors: string; image_url?: string; unit_amount_cents?: number | null; description?: string | null }
export interface RefundOrderSource extends UmbrellaBumpOrder {
  postsell_kit?: boolean; postsell_spray?: boolean; upsell_clarinha?: boolean; upsell_spray?: boolean; brush_units?: number;
  /** Produtos enviados pelo vendedor (plataforma de rastreio). */
  items?: unknown;
}
/** Only this transaction's items, not the tracking page's consolidated shipments. */
export function refundItems(order: RefundOrderSource): RefundItem[] {
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.flatMap((raw) => {
      const item = raw as { name?: unknown; quantity?: unknown; image_url?: unknown; amount_cents?: unknown; description?: unknown } | null;
      if (!item || typeof item.name !== "string" || !item.name.trim()) return [];
      const quantity = Number(item.quantity);
      return [{ kind: "seller", offer_id: "seller", title: item.name.trim(), quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 1, colors: "", image_url: typeof item.image_url === "string" && /^https:\/\//i.test(item.image_url) ? item.image_url : undefined,
        unit_amount_cents: typeof item.amount_cents === "number" && Number.isSafeInteger(item.amount_cents) && item.amount_cents >= 0 ? item.amount_cents : null,
        description: typeof item.description === "string" && item.description.trim() ? item.description.trim().slice(0, 500) : null }];
    });
  }
  if (order.postsell_kit || order.offer_type === "kit") return [{ kind: "kit_ritual", offer_id: "kit", title: "Kit Casa Seca", quantity: 1, colors: "" }];
  if (order.postsell_spray || order.offer_type === "spray") return [{ kind: "legacy", offer_id: "spray", title: "Oferta complementar", quantity: 1, colors: "" }];
  const items: RefundItem[] = [{ kind: "base", offer_id: order.offer_type ?? "single", title: "Guarda-chuva Dobrável Vivenpro", quantity: orderBaseUnits(order), colors: colorsSummary(baseOrderColors(order)) }];
  if (order.upsell_kit) items.push({ kind: hasPrintedBump(order) ? "umbrella_printed" : hasUmbrellaBump(order) ? "umbrella_extra" : "kit_ritual", offer_id: hasUmbrellaBump(order) ? "trio" : "kit", title: kitOrderLabel(order).replace(/^\+\s*/, ""), quantity: hasUmbrellaBump(order) ? 3 : 1, colors: "" });
  if (hasFiveBump(order)) items.push({ kind: "umbrella_printed", offer_id: "five", title: fiveOrderLabel(order).replace(/^\+\s*/, ""), quantity: 5, colors: "" });
  if (order.upsell_bottle) items.push({ kind: "legacy", offer_id: "legacy", title: "Item extra da compra", quantity: 1, colors: "" });
  if (order.upsell_clarinha) items.push({ kind: "legacy", offer_id: "legacy", title: "Item adicional da compra", quantity: 1, colors: "" });
  if (order.upsell_spray) items.push({ kind: "legacy", offer_id: "spray", title: "Oferta complementar", quantity: 1, colors: "" });
  if ((order.brush_units ?? 0) > 0) items.push({ kind: "brush", offer_id: "brush", title: "Escova lingual dupla face", quantity: order.brush_units ?? 0, colors: "" });
  return items;
}