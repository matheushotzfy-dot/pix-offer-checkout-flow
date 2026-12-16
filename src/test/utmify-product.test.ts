import { describe, expect, it } from "vitest";
import { utmifyProductName } from "../../supabase/functions/_shared/utmify-product";
import { umbrellaOrderColors, LEGACY_UMBRELLA_BUMP_ID } from "../../supabase/functions/_shared/umbrella-bump";

describe("nome do produto enviado somente à UTMify", () => {
  it.each([
    ["single", "Guarda-chuva Dobrável Vivenpro — 1 unidade"],
    ["duo", "Guarda-chuva Dobrável Vivenpro — Kit 2 unidades"],
    ["trio", "Guarda-chuva Dobrável Vivenpro — Kit 3 unidades"],
    ["mega", "Guarda-chuva Dobrável Vivenpro — Kit 5 unidades"],
  ])("identifica a oferta %s com o nome real", (offer_type, expected) => {
    expect(utmifyProductName({ offer_type })).toBe(expected);
  });

  it("identifica o order bump com os três guarda-chuvas estampados", () => {
    const colors = umbrellaOrderColors(["preto"], 1, true);
    expect(utmifyProductName({ offer_type: "single", quantity: 4, colors, upsell_kit: true })).toBe(
      "Guarda-chuva Dobrável Vivenpro — 1 unidade + Order Bump: 3 Guarda-chuvas Vivenpro Estampados (Floral, Borboletas e Corações)",
    );
  });

  it("identifica o trio estampado da oferta relâmpago", () => {
    const colors = umbrellaOrderColors(["preto", "branco"], 2, true);
    expect(utmifyProductName({ offer_type: "duo", quantity: 5, colors, upsell_kit: true, upsell_kit_flash: true })).toBe(
      "Guarda-chuva Dobrável Vivenpro — Kit 2 unidades + Oferta Relâmpago: 3 Guarda-chuvas Vivenpro Estampados (Floral, Borboletas e Corações)",
    );
  });

  it("preserva a identificação do trio liso antigo", () => {
    const colors = umbrellaOrderColors(["preto"], 1, true, LEGACY_UMBRELLA_BUMP_ID);
    expect(utmifyProductName({ offer_type: "single", quantity: 4, colors, upsell_kit: true })).toContain(
      "Order Bump: 3 Guarda-chuvas Vivenpro (Preto, Rosa Claro e Azul Claro)",
    );
  });

  it("identifica o Kit Casa Seca sem confundir com guarda-chuvas extras", () => {
    expect(utmifyProductName({ offer_type: "single", quantity: 1, upsell_kit: true })).toBe(
      "Guarda-chuva Dobrável Vivenpro — 1 unidade + Order Bump: Kit Casa Seca",
    );
  });
});
