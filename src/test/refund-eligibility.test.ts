import { describe, expect, it } from "vitest";
import { absenceRefundAt, refundEligibility } from "../../supabase/functions/_shared/refund-eligibility";

const order = { status: "paid", created_at: "2026-12-04T12:00:00Z", address_state: "SC" };
describe("Reembolso a qualquer momento, sem duplicar devolução por ausência", () => {
  it("permite solicitar após a primeira, segunda e terceira tentativas de entrega", () => {
    expect(absenceRefundAt(order)).toBe("2026-12-14T21:00:00.000Z");
    expect(refundEligibility(order, new Date("2026-12-10T17:20:00Z")).eligible).toBe(true);
    expect(refundEligibility(order, new Date("2026-12-11T17:40:00Z")).eligible).toBe(true);
    expect(refundEligibility(order, new Date("2026-12-14T18:10:00Z")).eligible).toBe(true);
  });
  it("não bloqueia só por previsão enquanto nenhuma solicitação foi emitida", () => {
    expect(refundEligibility(order, new Date("2026-12-14T21:00:00Z")).eligible).toBe(true);
    expect(refundEligibility({ ...order, status: "canceled" }).eligible).toBe(false);
  });
  it("não impõe prazo de 7 dias nem rejeita motivo de arrependimento", () => {
    const distantOrder = { ...order, address_state: "RR", created_at: "2026-11-20T12:00:00Z" };
    expect(refundEligibility(distantOrder, new Date("2026-12-05T06:00:00Z")).eligible).toBe(true);
  });
  it("segue a mesma referência de pagamento usada pelo rastreio", () => {
    expect(absenceRefundAt({ ...order, created_at: "2020-01-01T12:00:00Z", purchase_event_sent_at: order.created_at })).toBe("2026-12-14T21:00:00.000Z");
  });
  it("permite cancelar pedido não pago sem criar uma tentativa de entrega", () => {
    expect(refundEligibility({ ...order, status: "waiting_payment", created_at: "2020-01-01T12:00:00Z" }, new Date("2026-12-05T06:00:00Z"))).toEqual({ eligible: true, blocked_reason: null, absence_refund_at: null });
  });
  it("não admite pedido encerrado ou referência de pagamento inválida", () => {
    expect(refundEligibility({ ...order, status: "refunded" }).eligible).toBe(false);
    expect(refundEligibility({ ...order, created_at: "invalid" }).eligible).toBe(false);
  });
});