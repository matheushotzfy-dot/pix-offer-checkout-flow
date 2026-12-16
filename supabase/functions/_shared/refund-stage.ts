// Etapa do pagamento de um reembolso. Espelha public.refund_stage() do banco:
// a equipe paga até o fim do 5º dia útil; sem pagamento marcado o cliente informa
// uma nova chave PIX; com chave cadastrada, o 7º dia útil conclui sozinho.
import { maskPixKey } from "./pix-key.ts";

export type RefundStage = "awaiting_payment" | "attempt_failed" | "key_received" | "paid";
export interface RefundStageSource {
  status: string; previous_status: string;
  first_attempt_due_at?: string | null; auto_complete_at?: string | null;
  pix_key_submitted_at?: string | null; auto_complete_hold?: boolean | null;
}

const reached = (iso: string | null | undefined, now: Date) => {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  return Number.isFinite(time) && time <= now.getTime();
};

export function refundStage(r: RefundStageSource, now = new Date()): RefundStage {
  if (r.status === "completed") return "paid";
  // Compra sem pagamento confirmado não tem valor a devolver nem tentativa de pagamento.
  if (r.previous_status !== "paid") return "awaiting_payment";
  if (r.pix_key_submitted_at) return !r.auto_complete_hold && reached(r.auto_complete_at, now) ? "paid" : "key_received";
  return reached(r.first_attempt_due_at, now) ? "attempt_failed" : "awaiting_payment";
}

export interface RefundReceiptSource extends RefundStageSource {
  id: string; deadline_at: string; created_at: string;
  pix_key?: string | null; pix_key_type?: string | null;
}
/** O que a página pública recebe: etapa e chave mascarada, nunca a chave inteira. */
export function refundPublicReceipt(r: RefundReceiptSource, now = new Date()) {
  const stage = refundStage(r, now);
  return {
    id: r.id, status: stage === "paid" ? "completed" as const : r.status, deadline_at: r.deadline_at, created_at: r.created_at,
    previous_status: r.previous_status, stage,
    pix_key_type: r.pix_key_type ?? null, pix_key_masked: maskPixKey(r.pix_key_type, r.pix_key),
  };
}
export const REFUND_RECEIPT_COLUMNS = "id,order_id,status,deadline_at,created_at,previous_status,first_attempt_due_at,auto_complete_at,pix_key,pix_key_type,pix_key_submitted_at,auto_complete_hold";
