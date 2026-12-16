import { describe, expect, it } from "vitest";
import { canIssueAbsenceRefund, deliveryTimeline } from "../../supabase/functions/_shared/delivery-state";
const due = "2026-12-14T21:00:00Z";
describe("Entrega confirmada e emissão por ausência", () => {
  it("emite somente após terminar o terceiro dia previsto", () => {
    expect(canIssueAbsenceRefund("paid", null, due, new Date("2026-12-14T20:59:59Z"))).toBe(false);
    expect(canIssueAbsenceRefund("paid", null, due, new Date(due))).toBe(true);
  });
  it("não emite para uma entrega confirmada na primeira, segunda ou terceira tentativa", () => {
    for (const delivered of ["2026-12-10T15:00:00Z", "2026-12-11T16:00:00Z", "2026-12-14T17:00:00Z"]) {
      expect(canIssueAbsenceRefund("paid", delivered, due, new Date("2027-01-01T12:00:00Z"))).toBe(false);
      const steps = deliveryTimeline("2026-12-04T12:00:00Z", "São José", "SC", delivered, new Date("2027-01-01T12:00:00Z"));
      expect(steps.at(-1)?.key).toBe("delivered");
      expect(steps.some(step => step.key === "fail3" || step.key === "refund")).toBe(false);
    }
  });
  it("não duplica cancelamentos e inclui pedidos antigos elegíveis", () => {
    expect(canIssueAbsenceRefund("canceled", null, due, new Date("2027-01-01T12:00:00Z"))).toBe(false);
    expect(canIssueAbsenceRefund("paid", null, "2026-12-04T21:00:00Z", new Date("2027-01-01T12:00:00Z"))).toBe(true);
  });
  it("não mostra uma solicitação como emitida apenas por uma data calculada", () => {
    expect(deliveryTimeline("2026-12-04T12:00:00Z", "São José", "SC", null, new Date("2027-01-01T12:00:00Z")).some(step => step.key === "refund")).toBe(false);
  });
});
