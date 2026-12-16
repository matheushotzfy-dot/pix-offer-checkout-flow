import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
export { REFUND_BUSINESS_DAYS, REFUND_TERMS_VERSION, REFUND_REASONS, validRefundInput, validRefundQuery } from "../../supabase/functions/_shared/refund-rules";
export type { RefundItem } from "../../supabase/functions/_shared/refund-rules";
export { PIX_KEY_TYPES, PIX_KEY_LABELS, normalizePixKey, maskPixKey, validCpf } from "../../supabase/functions/_shared/pix-key";
export type { PixKeyType } from "../../supabase/functions/_shared/pix-key";
export { refundStage } from "../../supabase/functions/_shared/refund-stage";
export type { RefundStage } from "../../supabase/functions/_shared/refund-stage";
import type { RefundStage } from "../../supabase/functions/_shared/refund-stage";
import type { RefundItem } from "../../supabase/functions/_shared/refund-rules";
export interface RefundRequest {
  id: string; status: "requested" | "processing" | "completed"; deadline_at: string; created_at: string; previous_status: string; needs_approval?: boolean;
  /** Etapa do pagamento; ausente em solicitações que ainda aguardam aprovação. */
  stage?: RefundStage; pix_key_type?: string | null; pix_key_masked?: string | null;
}
export interface RefundPurchase {
  id: string; code: string; created_at: string; amount_cents: number; status: string; items: RefundItem[]; proof: string; verified: boolean; accessToken?: string; eligible: boolean; blocked_reason: string | null; request: RefundRequest | null;
}
export const reasonLabels: Record<string, string> = {
  arrependimento: "Me arrependi da compra", compra_duplicada: "Fiz a compra em duplicidade", prazo_entrega: "Prazo de entrega", produto_defeituoso: "Produto com defeito", produto_diferente: "Recebi um produto diferente", outro: "Outro motivo",
};
export async function refundCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("refund-request", { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null);
      throw new Error(details?.error ?? "Não foi possível concluir. Tente novamente.");
    }
    throw new Error("Não foi possível conectar. Tente novamente.");
  }
  return data as T;
}