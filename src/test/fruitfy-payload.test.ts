import { describe, expect, it } from "vitest";
import {
  buildFruitfyPayload,
  fruitfyOrderEmail,
} from "../../supabase/functions/_shared/fruitfy-payload";

describe("Fruitfy gateway email", () => {
  it("never sends the buyer's real email", () => {
    const order = Object.freeze({
      id: "test-order", customer_name: "Júlia Oliveira", customer_cpf: "0",
      customer_email: "buyer@real.test", amount_cents: 3999,
    });
    const payload = buildFruitfyPayload(order, "p");
    expect(payload.email).not.toBe(order.customer_email);
    expect(payload.email).toMatch(/^julia\d{3,4}oliveira@(gmail|hotmail)\.com$/);
    expect(order.customer_email).toBe("buyer@real.test");
  });
  it("is stable per order and handles empty names", () => {
    expect(fruitfyOrderEmail("Ana Souza", "o1")).toBe(fruitfyOrderEmail("Ana Souza", "o1"));
    expect(fruitfyOrderEmail("", "o2")).toMatch(/^cliente\d+@(gmail|hotmail)\.com$/);
  });
  it("uses both gmail and hotmail", () => {
    const domains = new Set(Array.from({ length: 40 }, (_, i) => fruitfyOrderEmail("Ana", `o${i}`).split("@")[1]));
    expect(domains).toEqual(new Set(["gmail.com", "hotmail.com"]));
  });
});
