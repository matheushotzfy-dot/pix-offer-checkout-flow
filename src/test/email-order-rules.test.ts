import { describe, expect, it } from "vitest";
import { canSendOrderConfirmation } from "../../supabase/functions/_shared/email-order-rules";
describe("Confirmação de compra somente após pagamento", () => {
  it("não confirma pedido cancelado, reembolsado ou sem pagamento", () => {
    for (const status of ["canceled", "refunded", "pending", "waiting_payment"]) expect(canSendOrderConfirmation({ status }, false)).toBe(false);
    expect(canSendOrderConfirmation({ status: "paid" }, false)).toBe(true);
  });
  it("pedido fictício só envia para um destinatário de teste explícito", () => {
    expect(canSendOrderConfirmation({ status: "paid", is_test: true }, false)).toBe(false);
    expect(canSendOrderConfirmation({ status: "paid", is_test: true }, true)).toBe(true);
  });
});