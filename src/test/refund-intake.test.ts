import { describe, it, expect } from "vitest";
import { refundIntakeReceipt } from "../../supabase/functions/_shared/refund-intake";
import { validRefundInput, validRefundQuery } from "../../supabase/functions/_shared/refund-rules";
import { refundDeadline } from "../../supabase/functions/_shared/refund-deadline";

describe("Solicitação pública para aprovação manual", () => {
  const intake = { id: "ee055801-0000-4000-8000-000000000001", deadline_at: "2026-12-18T07:44:00.000Z", created_at: "2026-12-05T07:44:00.000Z", previous_status: "paid" };
  it("aceita CPF ou código como consultas independentes", () => {
    expect(validRefundQuery("52998224725")).toBe(true);
    expect(validRefundQuery("EE055801")).toBe(true);
  });
  it("permite formulário sem token de compra, mantendo o aceite obrigatório", () => {
    const form = { type: "reembolso", reason: "arrependimento", details: "Gostaria de cancelar a compra", accepted: true };
    expect(validRefundInput(form)).toBe(true);
    expect(validRefundInput({ ...form, accepted: false })).toBe(false);
    // A descrição é opcional: vazia ou curta é aceita; só o motivo da lista é obrigatório.
    expect(validRefundInput({ ...form, details: "" })).toBe(true);
    expect(validRefundInput({ ...form, details: "ok" })).toBe(true);
    expect(validRefundInput({ ...form, details: "x".repeat(2001) })).toBe(false);
  });
  it("emite solicitação pendente de aprovação, não dinheiro devolvido", () => {
    expect(refundIntakeReceipt(intake).needs_approval).toBe(true);
    expect(refundIntakeReceipt(intake).status).toBe("requested");
    expect(refundIntakeReceipt(intake).previous_status).toBe("paid");
  });
  it("mantém dez dias úteis contados da emissão", () => {
    expect(refundDeadline(new Date(intake.created_at))).toBe(intake.deadline_at);
  });
  it("não expõe os dados de contato presentes no registro interno", () => {
    const receipt = refundIntakeReceipt({ ...intake, customer_email: "private@example.com", customer_cpf: "52998224725" } as typeof intake);
    expect(Object.keys(receipt)).toEqual(["id", "status", "deadline_at", "created_at", "previous_status", "needs_approval"]);
  });
});