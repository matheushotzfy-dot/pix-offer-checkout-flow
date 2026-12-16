import { describe, expect, it } from "vitest";
import { refundPublicReceipt, refundStage } from "../../supabase/functions/_shared/refund-stage";
import { maskPixKey, normalizePixKey, validCpf } from "../../supabase/functions/_shared/pix-key";
import { refundStageLabel } from "@/lib/adminRefunds";
import { refundStatusCopy } from "@/components/refund/RefundStatus";

// Emitido na quarta 16/12/2026: o 5º dia útil termina à meia-noite de 24/12 (Brasília)
// e o 7º, à meia-noite de 29/12 (o Natal, 25/12, não conta).
const base = { id: "r1", status: "requested", previous_status: "paid", created_at: "2026-12-16T15:00:00Z", deadline_at: "2026-12-31T15:00:00Z",
  first_attempt_due_at: "2026-12-24T03:00:00Z", auto_complete_at: "2026-12-29T03:00:00Z", pix_key_submitted_at: null as string | null, auto_complete_hold: false };
const at = (iso: string) => new Date(iso);

describe("etapas do pagamento do reembolso", () => {
  it("até o fim do 5º dia útil o cliente vê só o reembolso emitido", () => {
    expect(refundStage(base, at("2026-12-24T02:59:59Z"))).toBe("awaiting_payment");
  });
  it("passado o 5º dia útil sem pagamento marcado vira tentativa falha", () => {
    expect(refundStage(base, at("2026-12-24T03:00:00Z"))).toBe("attempt_failed");
  });
  it("pagamento marcado pela equipe encerra o caso em qualquer momento", () => {
    expect(refundStage({ ...base, status: "completed" }, at("2026-12-17T12:00:00Z"))).toBe("paid");
  });
  it("sem chave cadastrada nada é concluído sozinho, nem depois do 7º dia útil", () => {
    expect(refundStage(base, at("2027-01-15T12:00:00Z"))).toBe("attempt_failed");
  });
  it("com chave cadastrada fica aguardando pagamento até o fim do 7º dia útil e depois conclui", () => {
    const withKey = { ...base, pix_key_submitted_at: "2026-12-24T14:00:00Z" };
    expect(refundStage(withKey, at("2026-12-29T02:59:59Z"))).toBe("key_received");
    expect(refundStage(withKey, at("2026-12-29T03:00:00Z"))).toBe("paid");
  });
  it("'Ainda não pago' segura a conclusão automática", () => {
    expect(refundStage({ ...base, pix_key_submitted_at: "2026-12-24T14:00:00Z", auto_complete_hold: true }, at("2027-01-10T12:00:00Z"))).toBe("key_received");
  });
  it("compra sem pagamento confirmado nunca entra em tentativa falha", () => {
    expect(refundStage({ ...base, previous_status: "pending", first_attempt_due_at: null, auto_complete_at: null }, at("2027-01-10T12:00:00Z"))).toBe("awaiting_payment");
  });
  it("a página pública recebe a chave mascarada e nunca a chave inteira", () => {
    const receipt = refundPublicReceipt({ ...base, pix_key_submitted_at: "2026-12-24T14:00:00Z", pix_key: "52998224725", pix_key_type: "cpf" }, at("2026-12-26T12:00:00Z"));
    expect(receipt.stage).toBe("key_received");
    expect(receipt.pix_key_masked).toBe("***.982.247-**");
    expect(JSON.stringify(receipt)).not.toContain("52998224725");
  });
  it("concluído automaticamente aparece como concluído para o cliente", () => {
    expect(refundPublicReceipt({ ...base, pix_key_submitted_at: "2026-12-24T14:00:00Z", pix_key: "a@b.co", pix_key_type: "email" }, at("2026-12-30T12:00:00Z")).status).toBe("completed");
  });
});

describe("chave PIX", () => {
  it("aceita cada tipo no formato certo", () => {
    expect(normalizePixKey("cpf", "529.982.247-25")).toBe("52998224725");
    expect(normalizePixKey("cnpj", "11.222.333/0001-81")).toBe("11222333000181");
    expect(normalizePixKey("email", " Maria@Exemplo.com.br ")).toBe("maria@exemplo.com.br");
    expect(normalizePixKey("phone", "(11) 99999-8888")).toBe("+5511999998888");
    expect(normalizePixKey("phone", "+55 11 99999-8888")).toBe("+5511999998888");
    expect(normalizePixKey("random", "123E4567-E89B-12D3-A456-426614174000")).toBe("123e4567-e89b-12d3-a456-426614174000");
  });
  it("recusa chave que não combina com o tipo", () => {
    expect(normalizePixKey("cpf", "111.111.111-11")).toBeNull();
    expect(normalizePixKey("cpf", "52998224726")).toBeNull();
    expect(normalizePixKey("cnpj", "11.222.333/0001-80")).toBeNull();
    expect(normalizePixKey("email", "maria@exemplo")).toBeNull();
    expect(normalizePixKey("phone", "1133334444")).toBeNull();
    expect(normalizePixKey("random", "chave-qualquer")).toBeNull();
    expect(normalizePixKey("boleto", "52998224725")).toBeNull();
    expect(normalizePixKey("email", 123)).toBeNull();
  });
  it("valida o CPF da compra pelos dígitos verificadores", () => {
    expect(validCpf("529.982.247-25")).toBe(true);
    expect(validCpf("529.982.247-26")).toBe(false);
  });
  it("mascara cada tipo de chave", () => {
    expect(maskPixKey("phone", "+5511999998888")).toBe("(11) *****-8888");
    expect(maskPixKey("email", "maria@exemplo.com.br")).toBe("ma***@exemplo.com.br");
    expect(maskPixKey("random", "123e4567-e89b-12d3-a456-426614174000")).not.toContain("e89b");
    expect(maskPixKey(null, null)).toBeNull();
  });
});

describe("textos de cada etapa", () => {
  it("o painel mostra a data que importa em cada etapa", () => {
    const row = { first_attempt_due_at: base.first_attempt_due_at, auto_complete_at: base.auto_complete_at, auto_complete_hold: false, completed_at: null, completed_auto: false };
    expect(refundStageLabel({ ...row, stage: "awaiting_payment" })).toBe("Pagar até 23/12");
    expect(refundStageLabel({ ...row, stage: "attempt_failed" })).toBe("Tentativa falha, aguardando chave do cliente");
    expect(refundStageLabel({ ...row, stage: "key_received" })).toBe("Chave recebida, pagar até 28/12");
    expect(refundStageLabel({ ...row, stage: "key_received", auto_complete_hold: true })).toBe("Chave recebida, conclusão automática segurada");
    expect(refundStageLabel({ ...row, stage: "paid", completed_at: "2026-12-18T15:00:00Z" })).toBe("Pago por vocês em 18/12");
    expect(refundStageLabel({ ...row, stage: "paid", completed_at: "2026-12-29T04:00:00Z", completed_auto: true })).toBe("Pago automaticamente em 29/12");
  });
  it("o cliente vê o motivo da tentativa falha e depois a nova chave em até 10 dias úteis", () => {
    const request = { id: "r1", status: "requested" as const, deadline_at: base.deadline_at, created_at: base.created_at, previous_status: "paid" };
    expect(refundStatusCopy({ ...request, stage: "attempt_failed" }).text).toContain("o banco ou o recebedor é inválido ou recusou a transação");
    expect(refundStatusCopy({ ...request, stage: "attempt_failed" }).text).toContain("Pedimos desculpas pelo transtorno");
    expect(refundStatusCopy({ ...request, stage: "key_received" }).text).toContain("nova chave PIX em até 10 dias úteis");
    expect(refundStatusCopy({ ...request, stage: "paid" }).title).toBe("Reembolso efetuado com sucesso");
    expect(refundStatusCopy({ ...request, stage: "awaiting_payment" }).title).toBe("Solicitação de reembolso emitida");
  });
});
