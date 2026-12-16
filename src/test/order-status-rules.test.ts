import { describe, expect, it } from "vitest";
import { isPurchasedOrder } from "../../supabase/functions/_shared/order-status-rules";
describe("Status geral para compradores desde o início", () => {
  it("inclui compra paga, reembolsada e cancelada depois do pagamento", () => {
    expect(isPurchasedOrder("paid")).toBe(true);
    expect(isPurchasedOrder("refunded")).toBe(true);
    expect(isPurchasedOrder("canceled", "paid")).toBe(true);
  });
  it("não cobra PIX pendente nem inclui cancelamento sem compra paga", () => {
    expect(isPurchasedOrder("waiting_payment")).toBe(false);
    expect(isPurchasedOrder("pending")).toBe(false);
    expect(isPurchasedOrder("canceled", "waiting_payment")).toBe(false);
  });
});