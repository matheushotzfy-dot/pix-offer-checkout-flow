import { describe, it, expect } from "vitest";
import { printedKitMetrics } from "../../supabase/functions/_shared/printed-kit-metrics";
import { umbrellaOrderColors } from "../../supabase/functions/_shared/umbrella-bump";

const order = { status: "paid", offer_type: "single", quantity: 6, upsell_kit5: true,
  colors: umbrellaOrderColors(["branco"], 1, false, undefined, true), amount_cents: 6998 };
describe("Resultados dos kits estampados", () => {
  it("mede kit de 5 de R$ 49,99 sem cobrar de novo a taxa fixa", () => {
    const five = printedKitMetrics([order])[1];
    expect(five.gross).toBe(4999);
    expect(five.netAdded).toBe(4749);
    expect(five.bumpPaid).toBe(1);
  });
  it("separa relâmpago de R$ 29,99 de checkout", () => {
    const five = printedKitMetrics([{ ...order, amount_cents: 4998, upsell_kit5_flash: true }])[1];
    expect(five.flashGross).toBe(2999);
    expect(five.flashPaid).toBe(1);
    expect(five.bumpPaid).toBe(0);
  });
  it("não contabiliza testes, pedidos filhos ou PIX não pago como venda", () => {
    const five = printedKitMetrics([order, { ...order, is_test: true }, { ...order, parent_order_id: "pai" }, { ...order, status: "waiting_payment" }])[1];
    expect(five.orders).toBe(2);
    expect(five.paid).toBe(1);
    expect(five.conversion).toBe(0.5);
  });
  it("compara ticket pago sem somar os extras como novas vendas", () => {
    const five = printedKitMetrics([order, { status: "paid", amount_cents: 1999 }])[1];
    expect(five.ticketWith).toBe(6998);
    expect(five.ticketWithout).toBe(1999);
    expect(five.paidWithout).toBe(1);
  });
});