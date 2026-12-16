import { describe, expect, it } from "vitest";
import { shippingFromOrder } from "@/lib/admin/orderExtras";
import { UMBRELLA_BUMP_COLORS, UMBRELLA5_BUMP_COLORS } from "../../supabase/functions/_shared/umbrella-bump";

describe("Frete dos kits estampados no painel", () => {
  it("separa os R$ 49,99 do kit de cinco do PAC de R$ 3,99", () => {
    expect(shippingFromOrder({ offer_type: "single", amount_cents: 7397, upsell_kit5: true,
      upsell_kit5_flash: false, colors: ["preto", ...UMBRELLA5_BUMP_COLORS] })).toEqual({ kind: "pac", cents: 399, label: "PAC" });
  });
  it("separa os R$ 29,99 da relâmpago de cinco do SEDEX", () => {
    expect(shippingFromOrder({ offer_type: "single", amount_cents: 6288, upsell_kit5: true,
      upsell_kit5_flash: true, colors: ["preto", ...UMBRELLA5_BUMP_COLORS] })).toEqual({ kind: "sedex", cents: 1290, label: "SEDEX" });
  });
  it("reconhece os dois kits de checkout e o frete juntos", () => {
    expect(shippingFromOrder({ offer_type: "single", quantity: 9, amount_cents: 11396,
      upsell_kit: true, upsell_kit_flash: false, upsell_kit5: true, upsell_kit5_flash: false,
      colors: ["preto", ...UMBRELLA_BUMP_COLORS, ...UMBRELLA5_BUMP_COLORS] })).toEqual({ kind: "pac", cents: 399, label: "PAC" });
  });
  it("preserva o trio antigo de R$ 29,99", () => {
    expect(shippingFromOrder({ offer_type: "single", quantity: 4, amount_cents: 5397, upsell_kit: true,
      colors: ["preto", ...UMBRELLA_BUMP_COLORS] })).toEqual({ kind: "pac", cents: 399, label: "PAC" });
  });
});