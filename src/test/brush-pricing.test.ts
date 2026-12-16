import { describe, expect, it } from "vitest";
import { brushLine, flashFor } from "../../supabase/functions/_shared/brush-pricing";

describe("escova: item extra por quantidade de géis", () => {
  it.each([
    [1, 1, 1299],
    [2, 2, 2299],
    [3, 3, 3299],
    [4, 4, 3299],
  ])("%i gel(s): %i escova(s) por %i centavos", (gel, units, cents) => {
    expect(brushLine(gel, "bump")).toEqual({ mode: "bump", units, cents });
  });
});

describe("escova: relâmpago para quem não marcou o item extra", () => {
  it.each([
    [1, 1, 990],
    [2, 2, 1799],
    [3, 3, 2699],
    [4, 4, 2699],
  ])("%i gel(s): relâmpago de %i escova(s) por %i centavos", (gel, units, cents) => {
    expect(flashFor(gel, "none")).toEqual({ kind: "bump_flash", units, cents });
    expect(brushLine(gel, "bump_flash")).toEqual({ mode: "bump_flash", units, cents });
  });

  it("nunca mostra relâmpago para quem marcou o item extra", () => {
    for (const gel of [1, 2, 3, 4]) expect(flashFor(gel, "bump")).toBeNull();
  });
});

describe("escova: apenas 1 escova", () => {
  it("custa R$ 14,99 a partir de 2 géis", () => {
    for (const gel of [2, 3, 4]) expect(brushLine(gel, "single")).toEqual({ mode: "single", units: 1, cents: 1499 });
  });

  it("não existe no kit de 1 gel", () => {
    expect(brushLine(1, "single")).toBeNull();
    expect(brushLine(1, "single_flash")).toBeNull();
  });

  it("relâmpago: +3 escovas por R$ 19,99", () => {
    expect(flashFor(2, "single")).toEqual({ kind: "single_flash", units: 3, cents: 1999 });
    expect(brushLine(3, "single_flash")).toEqual({ mode: "single_flash", units: 4, cents: 1499 + 1999 });
  });
});
