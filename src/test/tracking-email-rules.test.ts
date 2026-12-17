import { describe, expect, it } from "vitest";
import { shouldNotifyAbsence, shouldNotifyTrackingStep, trackingNotificationKey } from "../../supabase/functions/_shared/tracking-email-rules";
describe("Somente os avisos essenciais", () => {
  it("avisa o trânsito uma vez, sem repetir em cada parada", () => {
    expect(shouldNotifyTrackingStep("posted", null)).toBe(true);
    expect(shouldNotifyTrackingStep("hub-0", "paid")).toBe(true);
    expect(trackingNotificationKey("hub-0")).toBe("transit");
    expect(shouldNotifyTrackingStep("hub-1", "posted")).toBe(false);
    expect(shouldNotifyTrackingStep("hub-2", "hub-1")).toBe(false);
    expect(shouldNotifyTrackingStep("hub-2", "transit")).toBe(false);
  });
  it("não envia avisos de separação, chegada, saída ou entrega confirmada", () => {
    for (const key of ["", "paid", "separation", "arrival", "out1", "out2", "out3", "delivered", "fail1", "fail2", "fail3", "refund"]) {
      expect(shouldNotifyTrackingStep(key, null)).toBe(false);
    }
  });
  it("avisa ausência só enquanto o pedido continua pago e não entregue", () => {
    expect(shouldNotifyAbsence("paid", null)).toBe(true);
    expect(shouldNotifyAbsence("paid", "2026-12-17T12:00:00Z")).toBe(false);
    expect(shouldNotifyAbsence("canceled", null)).toBe(false);
  });
});