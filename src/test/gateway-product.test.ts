import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { GATEWAY_PRODUCT_CODE } from "../../supabase/functions/_shared/gateway-product";
import { buildFruitfyPayload } from "../../supabase/functions/_shared/fruitfy-payload";

describe("gateway product privacy", () => {
  it("uses only an opaque product code for Mangofy and Atomopay", () => {
    expect(GATEWAY_PRODUCT_CODE).toMatch(/^PRD-\d+$/);
    const source = readFileSync("supabase/functions/generate-pix/index.ts", "utf8");
    expect(source.match(/const name = GATEWAY_PRODUCT_CODE;/g)).toHaveLength(2);
    expect(source).toContain("items: [{ code: GATEWAY_PRODUCT_CODE, name,");
    expect(source).toContain("description: name");
    expect(source).not.toContain("neutralName()");
  });

  it("Flow receives only the opaque code as product id and name", () => {
    const source = readFileSync("supabase/functions/generate-pix/index.ts", "utf8");
    expect(source).toContain("products: [{ id: GATEWAY_PRODUCT_CODE, name: GATEWAY_PRODUCT_CODE, quantity: 1, price: amount }]");
  });

  it("Fruitfy items contain only its configured ID, price and quantity", () => {
    const payload = buildFruitfyPayload({
      id: "order-1", customer_name: "Cliente Teste", customer_cpf: "0", amount_cents: 3999,
    }, "product-id");
    expect(payload.items).toEqual([{ id: "product-id", value: 3999, quantity: 1 }]);
  });
});