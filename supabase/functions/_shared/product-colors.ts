// Cores do Guarda-chuva Dobrável Vivenpro.
// Arquivo PURO (sem APIs do Deno): importado pelas funções do servidor, pelo
// site (via src/data/product.ts) e pelos testes — a lista é uma só.

export type ColorId = "preto" | "branco" | "rosa-claro" | "azul-claro" | "azul-escuro";

export const COLOR_IDS: ColorId[] = ["preto", "branco", "rosa-claro", "azul-claro", "azul-escuro"];

/** Prints belong only to the extra kits, never to the base color picker. */
export type PrintId = "estampa-floral" | "estampa-borboletas" | "estampa-coracoes"
  | "estampa-gatinhos" | "estampa-frutas" | "estampa-arco-iris"
  | "estampa-listras" | "estampa-bolinhas" | "estampa-xadrez" | "estampa-estrelas" | "estampa-folhagem";
export const PRINT_LABELS: Record<PrintId, string> = {
  "estampa-floral": "Floral",
  "estampa-borboletas": "Borboletas",
  "estampa-coracoes": "Corações",
  "estampa-gatinhos": "Gatinhos",
  "estampa-frutas": "Frutas",
  "estampa-arco-iris": "Arco-íris",
  "estampa-listras": "Listras",
  "estampa-bolinhas": "Bolinhas",
  "estampa-xadrez": "Xadrez",
  "estampa-estrelas": "Estrelas",
  "estampa-folhagem": "Folhagem",
};

export const COLOR_LABELS: Record<ColorId, string> = {
  preto: "Preto",
  branco: "Branco",
  "rosa-claro": "Rosa claro",
  "azul-claro": "Azul claro",
  "azul-escuro": "Azul escuro",
};

/** Ordem sugerida quando a pessoa ainda não escolheu: cores diferentes por unidade. */
const DEFAULT_ROTATION: ColorId[] = ["azul-escuro", "rosa-claro", "preto", "azul-claro", "branco"];

export function isColorId(value: unknown): value is ColorId {
  return typeof value === "string" && (COLOR_IDS as string[]).includes(value);
}

export function defaultColors(units: number): ColorId[] {
  const n = Math.max(0, Math.floor(units));
  return Array.from({ length: n }, (_, i) => DEFAULT_ROTATION[i % DEFAULT_ROTATION.length]);
}

/**
 * Garante exatamente `units` cores válidas: mantém as escolhidas e completa
 * (ou corta) o resto com a ordem sugerida. Nunca lança.
 */
export function normalizeColors(input: unknown, units: number): ColorId[] {
  const base = defaultColors(units);
  const list = Array.isArray(input) ? input : [];
  return base.map((fallback, i) => (isColorId(list[i]) ? list[i] : fallback));
}

/** "2× Azul escuro, 1× Rosa claro" — resumo para e-mail, painel e UTMify. */
export function colorsSummary(colors: unknown): string {
  if (!Array.isArray(colors) || colors.length === 0) return "";
  const counts = new Map<string, number>();
  const labels: Record<string, string> = { ...COLOR_LABELS, ...PRINT_LABELS };
  for (const c of colors) if (typeof c === "string" && Object.prototype.hasOwnProperty.call(labels, c)) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts.entries()].map(([c, n]) => `${n}× ${labels[c]}`).join(", ");
}
