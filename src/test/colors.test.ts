import { describe, expect, it } from "vitest";
import { COLOR_IDS, normalizeColors, colorsSummary } from "@/data/product";

describe("cores do guarda-chuva", () => {
  it("só existem 5 cores: preto, branco, rosa claro, azul claro e azul escuro", () => {
    expect(COLOR_IDS).toEqual(["preto", "branco", "rosa-claro", "azul-claro", "azul-escuro"]);
  });
  it("cada unidade do pedido recebe exatamente uma cor", () => {
    expect(normalizeColors(["preto"], 3)).toHaveLength(3);
    expect(normalizeColors(["preto", "branco", "preto", "rosa-claro"], 2)).toEqual(["preto", "branco"]);
  });
  it("cor fora da lista (ex.: vinho) é trocada por uma cor válida", () => {
    const out = normalizeColors(["vinho", "preto"], 2);
    expect(out[0]).not.toBe("vinho");
    expect(COLOR_IDS).toContain(out[0]);
    expect(out[1]).toBe("preto");
  });
  it("resume as cores por quantidade", () => {
    expect(colorsSummary(["preto", "preto", "rosa-claro"])).toBe("2× Preto, 1× Rosa claro");
  });
  it("resume as três estampas nos pedidos", () => {
    expect(colorsSummary(["estampa-floral", "estampa-borboletas", "estampa-coracoes"])).toBe("1× Floral, 1× Borboletas, 1× Corações");
  });
  it("não permite estampas no seletor principal", () => {
    expect(normalizeColors(["estampa-floral"], 1)).toEqual(["azul-escuro"]);
  });
});
