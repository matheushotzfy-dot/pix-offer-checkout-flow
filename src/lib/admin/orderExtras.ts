// Derivação do frete e do frasco extra a partir do pedido.
//
// O método de frete não é persistido em coluna própria: o valor cobrado é
// sempre `preço da oferta + frasco extra (R$ 14,99) + frete`. Como os fretes
// possíveis são fixos (grátis, PAC R$ 3,99 e SEDEX R$ 12,90), conseguimos
// reconstruir a escolha do cliente com precisão para 100% dos pedidos,
// inclusive os históricos.

import { UMBRELLA_BUMP_CENTS, UMBRELLA_FLASH_CENTS, UMBRELLA5_BUMP_CENTS, UMBRELLA5_FLASH_CENTS } from "../../../supabase/functions/_shared/umbrella-bump";

export const OFFER_BASE_CENTS: Record<string, number> = {
  // Vivenpro: 1, 2, 3 ou 5 guarda-chuvas.
  single: 1999,
  duo: 2999,
  trio: 3999,
  mega: 4999,
  // Ofertas pós-PIX (pedido filho, sem frete próprio): Spray Firminha.
  kit: 1999,
  spray: 1999,
};

/**
 * Preços praticados ao longo do tempo. O primeiro item é o vigente; os demais
 * são tabelas antigas, mantidas para reconstruir o frete de pedidos históricos
 * (o reajuste de set/2026 vale só para compras a partir dele).
 */
export const OFFER_BASE_HISTORY_CENTS: Record<string, number[]> = {
  single: [1999, 3299, 2699, 2999, 3999],
  duo: [2999, 4999, 4399, 4499, 5999],
  trio: [3999, 5999, 5399, 5499, 6999],
  mega: [4999, 3999, 8999, 7399, 8499],
  kit: [1999],
  spray: [1999],
};



export const POSTSELL_KIT_CENTS = 1999;
/** Spray Firminha 250ml vendido depois do PIX aprovado. */
export const POSTSELL_SPRAY_CENTS = 1999;


export const UPSELL_BOTTLE_CENTS = 1499;
export const UPSELL_CLARINHA_CENTS = 1999;
/** Trio estampado comprado como order bump na tela de dados. */
export const UPSELL_KIT_CENTS = UMBRELLA_BUMP_CENTS;
/** Trio estampado aceito na oferta relâmpago ao gerar o PIX. */
export const UPSELL_KIT_FLASH_CENTS = UMBRELLA_FLASH_CENTS;
/** Spray Firminha aceito na Oferta Dois, antes de gerar o PIX. */
export const UPSELL_SPRAY_CENTS = 1999;
/**
 * Preços já praticados no bump do kit. O primeiro é o vigente; os antigos
 * ficam para reconstruir o frete de pedidos históricos.
 */
export const UPSELL_KIT_HISTORY_CENTS = [UPSELL_KIT_CENTS, 2999, 2499];

export type ShippingKind = "free" | "pac" | "sedex" | "unknown";

export interface ShippingInfo {
  kind: ShippingKind;
  cents: number;
  label: string;
}

const SHIPPING_BY_CENTS: Record<number, ShippingInfo> = {
  0: { kind: "free", cents: 0, label: "Grátis" },
  399: { kind: "pac", cents: 399, label: "PAC" },
  1290: { kind: "sedex", cents: 1290, label: "SEDEX" },
};

export interface ShippingSource {
  offer_type: string | null;
  amount_cents: number | null;
  upsell_bottle?: boolean | null;
  upsell_clarinha?: boolean | null;
  upsell_kit?: boolean | null;
  upsell_kit_flash?: boolean | null;
  upsell_kit5?: boolean | null;
  upsell_kit5_flash?: boolean | null;
  quantity?: number | null;
  colors?: unknown;
  upsell_spray?: boolean | null;
  brush_cents?: number | null;
}

/** Reconstrói o frete escolhido no checkout (aceita tabelas de preço antigas). */
export function shippingFromOrder(order: ShippingSource): ShippingInfo {
  const bases = OFFER_BASE_HISTORY_CENTS[order.offer_type ?? ""] ?? null;
  if (!bases || typeof order.amount_cents !== "number") {
    return { kind: "unknown", cents: 0, label: "—" };
  }
  const fixedExtra =
    (order.upsell_bottle === true ? UPSELL_BOTTLE_CENTS : 0) +
    (order.upsell_clarinha === true ? UPSELL_CLARINHA_CENTS : 0) +
    (order.upsell_spray === true ? UPSELL_SPRAY_CENTS : 0) +
    (Number(order.brush_cents) || 0);
  // O kit pode ter entrado pelo bump (R$ 24,99) ou pela oferta relâmpago (R$ 19,99).
  const kitOptions =
    order.upsell_kit === true
      ? order.upsell_kit_flash === true
        ? [UPSELL_KIT_FLASH_CENTS]
        : UPSELL_KIT_HISTORY_CENTS
      : [0];
  const fiveOptions = order.upsell_kit5 === true
    ? [order.upsell_kit5_flash === true ? UMBRELLA5_FLASH_CENTS : UMBRELLA5_BUMP_CENTS]
    : [0];
  let lastDiff = 0;
  for (const five of fiveOptions) for (const kit of kitOptions) {
    for (const base of bases) {
      lastDiff = order.amount_cents - base - fixedExtra - kit - five;
      const hit = SHIPPING_BY_CENTS[lastDiff];
      if (hit) return hit;
    }
  }
  return { kind: "unknown", cents: Math.max(0, lastDiff), label: "—" };

}
