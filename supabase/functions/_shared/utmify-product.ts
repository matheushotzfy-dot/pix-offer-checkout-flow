// Nome real e padronizado do produto enviado SOMENTE para a UTMify.
// Os gateways de pagamento não importam este módulo: continuam recebendo
// apenas identificadores ou descrições aleatórias, sem o nome do produto.

import { hasPrintedBump, hasUmbrellaBump, hasFiveBump, fiveOrderLabel } from "./umbrella-bump.ts";

export interface UtmifyProductSource {
  offer_type?: string | null;
  quantity?: number | null;
  colors?: unknown;
  upsell_kit_flash?: boolean | null;
  postsell_kit?: boolean | null;
  postsell_kit_child?: boolean | null;
  upsell_bottle?: boolean | null;
  upsell_clarinha?: boolean | null;
  upsell_kit?: boolean | null;
  upsell_spray?: boolean | null;
  postsell_spray?: boolean | null;
  brush_units?: number | null;
}

const PRODUCT_NAME = "Guarda-chuva Dobrável Vivenpro";

const OFFER_NAMES: Record<string, string> = {
  single: `${PRODUCT_NAME} — 1 unidade`,
  duo: `${PRODUCT_NAME} — Kit 2 unidades`,
  trio: `${PRODUCT_NAME} — Kit 3 unidades`,
  mega: `${PRODUCT_NAME} — Kit 5 unidades`,
  kit: `${PRODUCT_NAME} — Kit 3 unidades`,
  spray: `${PRODUCT_NAME} — Oferta complementar`,
};

/**
 * Exemplos:
 * - "Guarda-chuva Dobrável Vivenpro — Kit 2 unidades"
 * - "Guarda-chuva Dobrável Vivenpro — 1 unidade + Order Bump: 3 Guarda-chuvas Vivenpro Estampados (Floral, Borboletas e Corações)"
 * - "Guarda-chuva Dobrável Vivenpro — 1 unidade + Oferta Relâmpago: Kit Casa Seca"
 */
export function utmifyProductName(order: UtmifyProductSource): string {
  const offer = String(order?.offer_type || "single");
  const base = OFFER_NAMES[offer] || `${PRODUCT_NAME} — Oferta ${offer}`;
  const extras: string[] = [];
  const extraPrefix = order?.upsell_kit_flash === true ? "Oferta Relâmpago" : "Order Bump";

  if (order?.upsell_bottle === true) extras.push("Order Bump: 1 Guarda-chuva Vivenpro Extra");
  if (order?.upsell_clarinha === true) extras.push("Order Bump: Item Adicional Vivenpro");

  if (order?.upsell_kit === true) {
    if (hasUmbrellaBump(order)) {
      extras.push(hasPrintedBump(order)
        ? `${extraPrefix}: 3 Guarda-chuvas Vivenpro Estampados (Floral, Borboletas e Corações)`
        : `${extraPrefix}: 3 Guarda-chuvas Vivenpro (Preto, Rosa Claro e Azul Claro)`);
    } else {
      extras.push(`${extraPrefix}: Kit Casa Seca`);
    }
  }

  if (order && hasFiveBump(order)) {
    extras.push(`${(order as { upsell_kit5_flash?: boolean }).upsell_kit5_flash === true ? "Oferta Relâmpago" : "Order Bump"}: ${fiveOrderLabel(order).replace(/^\+\s*/, "")}`);
  }
  if (order?.upsell_spray === true) extras.push("Order Bump: Oferta Complementar Vivenpro");
  if (Number(order?.brush_units) > 0) extras.push(`Order Bump: ${Number(order.brush_units)} Itens Adicionais Vivenpro`);

  return [base, ...extras].join(" + ");
}
