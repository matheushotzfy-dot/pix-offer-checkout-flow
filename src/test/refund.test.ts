import { describe, it, expect, vi } from "vitest";
import { refundItems, validRefundInput, validRefundQuery, REFUND_BUSINESS_DAYS } from "../../supabase/functions/_shared/refund-rules";
import { refundDeadline } from "../../supabase/functions/_shared/refund-deadline";
import { checkRefundProof, makeRefundProof } from "../../supabase/functions/_shared/refund-proof";
describe("Cancelamento e reembolso", () => {
  it("aceita CPF com ou sem máscara e código de compra de 8 caracteres", () => {
    expect(validRefundQuery("529.982.247-25")).toBe(true);
    expect(validRefundQuery("52998224725")).toBe(true);
    expect(validRefundQuery("5F6A3FE0")).toBe(true);
    expect(validRefundQuery("5F6A3F")).toBe(false);
    expect(validRefundQuery("123),status.eq.paid")).toBe(false);
  });
  it("exige motivo e concordância com os termos antes de solicitar", () => {
    const input = { type: "cancelamento", reason: "arrependimento", details: "Não quero mais esta compra", accepted: true };
    expect(validRefundInput(input)).toBe(true);
    expect(validRefundInput({ ...input, accepted: false })).toBe(false);
    expect(validRefundInput({ ...input, reason: "" })).toBe(false);
  });
  it("aceita todos os motivos após a compra, inclusive arrependimento e prazo", () => {
    for (const reason of ["arrependimento", "compra_duplicada", "prazo_entrega", "produto_defeituoso", "produto_diferente", "outro"]) {
      expect(validRefundInput({ type: "reembolso", reason, details: "Solicitação após a compra", accepted: true })).toBe(true);
    }
  });
  it("reconstitui os produtos comprados com trio estampado sem duplicar unidades", () => {
    const items = refundItems({ offer_type: "duo", quantity: 5, upsell_kit: true, colors: ["preto", "branco", "estampa-floral", "estampa-borboletas", "estampa-coracoes"] });
    expect(items.map(i => i.quantity)).toEqual([2, 3]);
    expect(items[0].colors).toContain("Preto");
    expect(items[1].kind).toBe("umbrella_printed");
    expect(items[1].title).toContain("Floral");
    expect(items[1].title).toContain("Borboletas");
    expect(items[1].title).toContain("Corações");
  });
  it("não troca o produto dos pedidos antigos pelo trio estampado", () => {
    const items = refundItems({ offer_type: "duo", quantity: 2, upsell_kit: true });
    expect(items[1].title).toBe("Kit Casa Seca");
    expect(items[1].quantity).toBe(1);
  });
  it("usa prazo de 10 dias úteis, não 10 dias corridos", () => {
    expect(REFUND_BUSINESS_DAYS).toBe(10);
    expect(refundDeadline(new Date("2026-12-05T06:08:00Z"))).toBe("2026-12-18T06:08:00.000Z");
    expect(refundDeadline(new Date("2026-12-18T06:08:00Z"))).toBe("2027-01-05T06:08:00.000Z");
  });
  it("a autorização da consulta só permite solicitar para a própria compra", async () => {
    const id = "7436cddd-74e4-4e3d-a174-70f4ae80e6a8";
    const proof = await makeRefundProof(id, "test-secret");
    expect(await checkRefundProof(proof, id, "test-secret")).toBe(true);
    expect(await checkRefundProof(proof, "2cd42ed6-5da2-4c37-b6c3-ce552210737e", "test-secret")).toBe(false);
    expect(await checkRefundProof(proof, id, "wrong-secret")).toBe(false);
  });
  it("a autorização da consulta expira após 30 minutos", async () => {
    const id = "7436cddd-74e4-4e3d-a174-70f4ae80e6a8";
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const proof = await makeRefundProof(id, "test-secret");
      clock.mockReturnValue(now + 30 * 60 * 1000 + 1);
      expect(await checkRefundProof(proof, id, "test-secret")).toBe(false);
    } finally { clock.mockRestore(); }
  });
});