import { describe, expect, it } from "vitest";
import { shouldNotifyTrackingStep } from "../../supabase/functions/_shared/tracking-email-rules";
describe("Atualizações posteriores do pedido", () => {
  it("envia nova etapa, não apenas o primeiro aviso", () => {
    expect(shouldNotifyTrackingStep("hub-1", "collected")).toBe(true);
    expect(shouldNotifyTrackingStep("hub-1", "hub-1")).toBe(false);
  });
  it("avisa entrega confirmada e não repete ausências tratadas pela jornada", () => {
    expect(shouldNotifyTrackingStep("delivered", "out3")).toBe(true);
    expect(shouldNotifyTrackingStep("fail1", "out1")).toBe(false);
    expect(shouldNotifyTrackingStep("refund", "fail3")).toBe(false);
  });
});