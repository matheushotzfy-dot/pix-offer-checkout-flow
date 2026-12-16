import { describe, it, expect } from "vitest";
import { UPSELL_KIT, KIT_BUMP_ENABLED, umbrellaOrderColors, hasUmbrellaBump, orderBaseUnits, kitOrderLabel } from "@/data/product";
import { buildPurchaseCustomData } from "../../supabase/functions/_shared/purchase-contents";
import { shouldShowKitFlash, LEGACY_UMBRELLA_BUMP_ID, umbrellaBumpPriceCents } from "../../supabase/functions/_shared/umbrella-bump";

describe("3 guarda-chuvas extras", () => {
  it("custa R$ 39,99 no checkout", () => expect(UPSELL_KIT.priceCents).toBe(3999));
  it("custa R$ 19,99 na oferta relâmpago", () => expect(UPSELL_KIT.flashPriceCents).toBe(1999));
  it.each([0, 399, 1290])("preserva preço antigo e novo com frete %i", (shipping) => {
    for (const offer of ["single", "duo", "trio", "mega"]) {
      const units = { single: 1, duo: 2, trio: 3, mega: 5 }[offer] ?? 1;
      const base = { single: 1999, duo: 2999, trio: 3999, mega: 4999 }[offer] ?? 1999;
      for (const price of [2999, 3999]) {
        const order = { offer_type: offer, quantity: units + 3, colors: umbrellaOrderColors([], units, true), upsell_kit: true, amount_cents: base + price + shipping };
        expect(umbrellaBumpPriceCents(order)).toBe(price);
        expect(umbrellaBumpPriceCents({ ...order, upsell_kit_flash: true, amount_cents: base + 1999 + shipping })).toBe(1999);
      }
    }
  });
  it("está ligado", () => expect(KIT_BUMP_ENABLED).toBe(true));
  it("não mostra relâmpago para quem já adicionou", () => expect(shouldShowKitFlash(true, true)).toBe(false));
  it("mostra relâmpago para quem não adicionou", () => expect(shouldShowKitFlash(true, false)).toBe(true));
  it("adiciona exatamente 3 unidades", () => expect(UPSELL_KIT.quantity).toBe(3));
  it("envia floral, borboletas e corações nos extras", () => {
    const colors = umbrellaOrderColors(["branco"], 1, true);
    expect(colors).toEqual(["branco", "estampa-floral", "estampa-borboletas", "estampa-coracoes"]);
    expect(new Set(colors.slice(1)).size).toBe(3);
  });
  it("sem aceitar não adiciona unidades", () => expect(umbrellaOrderColors(["branco"], 1, false)).toEqual(["branco"]));
  it("preserva o trio liso de páginas antigas", () => {
    const colors = umbrellaOrderColors(["branco"], 1, true, LEGACY_UMBRELLA_BUMP_ID);
    expect(colors).toEqual(["branco", "preto", "rosa-claro", "azul-claro"]);
    expect(kitOrderLabel({ offer_type: "single", quantity: 4, upsell_kit: true, colors })).toBe("+ 3 guarda-chuvas Vivenpro (1× Preto, 1× Rosa claro, 1× Azul claro)");
  });
  it("preserva o kit anterior nos pedidos históricos", () => {
    const legacy = { offer_type: "single", quantity: 1, upsell_kit: true };
    expect(hasUmbrellaBump(legacy)).toBe(false);
    expect(kitOrderLabel(legacy)).toBe("+ Kit Casa Seca");
  });
  it.each([["single", 1], ["duo", 2], ["trio", 3], ["mega", 5]])("soma três sem duplicar no Meta para %s", (offer, units) => {
    const order = { id: "test", offer_type: String(offer), quantity: Number(units) + 3, colors: umbrellaOrderColors([], Number(units), true), upsell_kit: true, amount_cents: 4998 };
    expect(orderBaseUnits(order)).toBe(units);
    const data = buildPurchaseCustomData(order);
    expect(data.num_items).toBe(Number(units) + 3);
    expect(data.contents[1].quantity).toBe(3);
    expect(data.contents[1].id).toBe(UPSELL_KIT.id);
  });
});

import { UPSELL_KIT5, flashKitsFor, hasFiveBump, umbrella5PriceCents, fiveOrderLabel } from "@/data/product";

describe("5 guarda-chuvas estampados", () => {
  it("envia gatinhos, frutas, arco-íris, estrelas e folhagem confirmados pelo dono", () => {
    expect(umbrellaOrderColors(["branco"], 1, false, undefined, true)).toEqual([
      "branco", "estampa-gatinhos", "estampa-frutas", "estampa-arco-iris", "estampa-estrelas", "estampa-folhagem",
    ]);
  });
  it("preserva composição, unidades e preço de compras anteriores do quinteto", () => {
    const order = { offer_type: "single", quantity: 6, upsell_kit5: true, amount_cents: 6998,
      colors: ["branco", "estampa-listras", "estampa-bolinhas", "estampa-xadrez", "estampa-estrelas", "estampa-folhagem"] };
    expect(hasFiveBump(order)).toBe(true);
    expect(orderBaseUnits(order)).toBe(1);
    expect(umbrella5PriceCents(order)).toBe(4999);
    expect(fiveOrderLabel(order)).toContain("1× Listras, 1× Bolinhas, 1× Xadrez");
  });
  it("custa R$ 49,99 no checkout", () => expect(UPSELL_KIT5.priceCents).toBe(4999));
  it("custa R$ 29,99 na oferta relâmpago", () => expect(UPSELL_KIT5.flashPriceCents).toBe(2999));
  it("não repete nenhuma estampa do kit de 3", () => {
    expect(UPSELL_KIT5.colors).toHaveLength(5);
    for (const c of UPSELL_KIT5.colors) expect(UPSELL_KIT.colors).not.toContain(c);
  });
  it("relâmpago oferece somente o trio de R$ 19,99", () => {
    expect(flashKitsFor(true, false, false)).toEqual(["trio"]);
    expect(UPSELL_KIT.flashPriceCents).toBe(1999);
  });
  it("marcar o quinteto não impede a relâmpago do trio", () => {
    expect(flashKitsFor(true, false, true)).toEqual(["trio"]);
  });
  it("marcar o trio segue direto ao PIX sem ofertar o quinteto", () => {
    expect(flashKitsFor(true, true, false)).toEqual([]);
    expect(flashKitsFor(true, true, true)).toEqual([]);
    expect(flashKitsFor(false, false, false)).toEqual([]);
  });
  it("pedido com os dois kits separa unidades e preços", () => {
    const colors = umbrellaOrderColors(["branco"], 1, true, undefined, true);
    const order = { offer_type: "single", quantity: 9, colors, upsell_kit: true, upsell_kit5: true, upsell_kit5_flash: false, amount_cents: 1999 + 3999 + 4999 + 399 };
    expect(hasFiveBump(order)).toBe(true);
    expect(orderBaseUnits(order)).toBe(1);
    expect(umbrellaBumpPriceCents(order)).toBe(3999);
    expect(umbrella5PriceCents(order)).toBe(4999);
    expect(umbrella5PriceCents({ ...order, upsell_kit5_flash: true, upsell_kit_flash: true, amount_cents: 1999 + 1999 + 2999 })).toBe(2999);
    const data = buildPurchaseCustomData({ id: "t", ...order });
    expect(data.num_items).toBe(9);
  });
  it("pedido antigo sem kit de 5 não muda", () => {
    const order = { offer_type: "duo", quantity: 2, colors: ["preto", "branco"], amount_cents: 2999 };
    expect(hasFiveBump(order)).toBe(false);
    expect(orderBaseUnits(order)).toBe(2);
  });
});
