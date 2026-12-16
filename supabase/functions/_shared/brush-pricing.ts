// Regras de preço da escova lingual (item extra + oferta relâmpago).
// Arquivo PURO (sem APIs do Deno): é importado pelas funções do servidor e
// pelos testes do site. Espelhado em src/data/product.ts (BRUSH_*).
//
// Modos:
//  - none          sem escova
//  - bump          item extra marcado no checkout (N escovas = N géis)
//  - bump_flash    recusou o item extra e aceitou a relâmpago (N escovas)
//  - single        marcou "só 1 escova" (R$ 14,99; não existe no kit de 1)
//  - single_flash  "só 1 escova" + relâmpago "+3 escovas por R$ 19,99"

export type BrushMode = "none" | "bump" | "bump_flash" | "single" | "single_flash";
export const BRUSH_MODES: BrushMode[] = ["none", "bump", "bump_flash", "single", "single_flash"];

/** Item extra por quantidade de géis: escovas = géis. */
export const BRUSH_BUMP_CENTS: Record<number, number> = { 1: 1299, 2: 2299, 3: 3299, 4: 3299 };
/** Relâmpago para quem não marcou o item extra. */
export const BRUSH_FLASH_CENTS: Record<number, number> = { 1: 990, 2: 1799, 3: 2699, 4: 2699 };
export const BRUSH_SINGLE_CENTS = 1499;
export const BRUSH_SINGLE_FLASH_UNITS = 3;
export const BRUSH_SINGLE_FLASH_CENTS = 1999;

export interface BrushLine {
  mode: BrushMode;
  units: number;
  cents: number;
}

/**
 * Preço e quantidade de escovas para um kit de `gelQty` géis.
 * Retorna `null` se a combinação não é permitida (ex.: "só 1 escova" no kit de 1).
 */
export function brushLine(gelQty: number, mode: BrushMode): BrushLine | null {
  if (!BRUSH_BUMP_CENTS[gelQty]) return null;
  switch (mode) {
    case "none":
      return { mode, units: 0, cents: 0 };
    case "bump":
      return { mode, units: gelQty, cents: BRUSH_BUMP_CENTS[gelQty] };
    case "bump_flash":
      return { mode, units: gelQty, cents: BRUSH_FLASH_CENTS[gelQty] };
    case "single":
      return gelQty >= 2 ? { mode, units: 1, cents: BRUSH_SINGLE_CENTS } : null;
    case "single_flash":
      return gelQty >= 2
        ? { mode, units: 1 + BRUSH_SINGLE_FLASH_UNITS, cents: BRUSH_SINGLE_CENTS + BRUSH_SINGLE_FLASH_CENTS }
        : null;
    default:
      return null;
  }
}

/** Qual relâmpago aparece depois de "Gerar PIX" (null = vai direto ao PIX). */
export function flashFor(gelQty: number, mode: "none" | "bump" | "single"):
  | { kind: "bump_flash"; units: number; cents: number }
  | { kind: "single_flash"; units: number; cents: number }
  | null {
  if (mode === "bump") return null; // regra do dono: nunca relâmpago após o item extra
  if (mode === "single") return { kind: "single_flash", units: BRUSH_SINGLE_FLASH_UNITS, cents: BRUSH_SINGLE_FLASH_CENTS };
  const cents = BRUSH_FLASH_CENTS[gelQty];
  return cents ? { kind: "bump_flash", units: gelQty, cents } : null;
}

export function brushLabel(units: number): string {
  return units === 1 ? "1 escova lingual dupla face" : `${units} escovas linguais dupla face`;
}
