import { describe, expect, it } from "vitest";
import { offers, ORDER_BUMPS_ENABLED, BRUSH_OFFERS_ENABLED } from "@/data/product";

const byId = (id: string) => offers.find((o) => o.id === id);

describe("tabela de preços do Guarda-chuva Vivenpro", () => {
  it("tem quatro opções: 1, 2, 3 e 5 unidades", () => {
    expect(offers.map((o) => o.quantity)).toEqual([1, 2, 3, 5]);
  });
  it("1 unidade custa R$ 19,99", () => {
    expect(byId("single")).toMatchObject({ quantity: 1, priceCents: 1999 });
  });
  it("2 unidades custam R$ 29,99", () => {
    expect(byId("duo")).toMatchObject({ quantity: 2, priceCents: 2999 });
  });
  it("3 unidades custam R$ 39,99", () => {
    expect(byId("trio")).toMatchObject({ quantity: 3, priceCents: 3999 });
  });
  it("5 unidades custam R$ 49,99", () => {
    expect(byId("mega")).toMatchObject({ quantity: 5, priceCents: 4999 });
  });
});

describe("ofertas extras", () => {
  it("order bumps ficam desativados até o novo produto ser definido", () => {
    expect(ORDER_BUMPS_ENABLED).toBe(false);
  });
  it("a escova do produto anterior não é mais oferecida", () => {
    expect(BRUSH_OFFERS_ENABLED).toBe(false);
  });
});
