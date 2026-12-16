export const PIX_REMINDER_DELAY_MS = 5 * 60 * 1000;
export type PixEmailStage = "generated" | "recovery";
export interface PixEmailState {
  status: string;
  is_test?: boolean;
  pix_code?: string | null;
  pix_generated_at?: string | null;
  created_at: string;
  pix_generated_email_sent_at?: string | null;
  pix_recovery_email_sent_at?: string | null;
  parent_order_id?: string | null;
  postsell_kit?: boolean;
  postsell_spray?: boolean;
}
export function canSendPixEmail(order: PixEmailState, stage: PixEmailStage, now: Date, testRecipient = false): boolean {
  if (!["pending", "waiting_payment"].includes(order.status) || !order.pix_code?.trim()) return false;
  if (order.is_test && !testRecipient) return false;
  if (order.parent_order_id || order.postsell_kit || order.postsell_spray) return false;
  const generated = order.pix_generated_at ?? order.created_at;
  const age = now.getTime() - Date.parse(generated);
  if (!Number.isFinite(age) || age < 0 || age >= 24 * 60 * 60 * 1000) return false;
  return stage === "generated"
    ? Boolean(order.pix_generated_at) && !order.pix_generated_email_sent_at
    : age >= PIX_REMINDER_DELAY_MS && !order.pix_recovery_email_sent_at;
}