import { describe, expect, it } from "vitest";
import { canSendPixEmail } from "../../supabase/functions/_shared/pix-email-rules";
const order = { status: "waiting_payment", pix_code: "test-pix", created_at: "2026-12-05T09:00:00Z", pix_generated_at: "2026-12-05T10:00:00Z" };
describe("Avisos de PIX", () => {
  it("envia aviso assim que o PIX foi gerado", () => {
    expect(canSendPixEmail(order, "generated", new Date("2026-12-05T10:00:00Z"))).toBe(true);
  });
  it("espera cinco minutos da geração, não da criação", () => {
    expect(canSendPixEmail(order, "recovery", new Date("2026-12-05T10:04:59Z"))).toBe(false);
    expect(canSendPixEmail(order, "recovery", new Date("2026-12-05T10:05:00Z"))).toBe(true);
  });
  it("não cobra quem já pagou ou cancelou", () => {
    for (const status of ["paid", "canceled", "refunded"]) expect(canSendPixEmail({ ...order, status }, "recovery", new Date("2026-12-05T10:06:00Z"))).toBe(false);
  });
  it("não envia sem PIX nem repete aviso aceito", () => {
    expect(canSendPixEmail({ ...order, pix_code: "" }, "recovery", new Date("2026-12-05T10:06:00Z"))).toBe(false);
    expect(canSendPixEmail({ ...order, pix_recovery_email_sent_at: "2026-12-05T10:05:00Z" }, "recovery", new Date("2026-12-05T10:06:00Z"))).toBe(false);
  });
  it("isola pedidos fictícios dos envios automáticos", () => {
    expect(canSendPixEmail({ ...order, is_test: true }, "generated", new Date("2026-12-05T10:00:00Z"))).toBe(false);
    expect(canSendPixEmail({ ...order, is_test: true }, "generated", new Date("2026-12-05T10:00:00Z"), true)).toBe(true);
  });
});