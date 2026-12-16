import { wallClockInstant } from "./delivery-state.ts";
import { computeMilestones } from "./tracking-timeline.ts";

export interface RefundDeliverySource {
  status: string;
  created_at: string;
  purchase_event_sent_at?: string | null;
  address_state?: string | null;
  delivered_at?: string | null;
}
export interface RefundEligibility { eligible: boolean; blocked_reason: string | null; absence_refund_at: string | null }

/** Deliberately follows the tracking page's reference and absence-return refund milestone. */
export function absenceRefundAt(order: RefundDeliverySource): string | null {
  if (order.status !== "paid" || order.delivered_at) return null;
  const reference = order.purchase_event_sent_at ?? order.created_at;
  if (!Number.isFinite(new Date(reference).getTime())) return null;
  const attempt = computeMilestones(reference, order.address_state ?? "").refundScheduled;
  // Milestones use Brasília wall-clock dates; convert back to an absolute instant.
  return wallClockInstant(attempt);
}

export function refundEligibility(order: RefundDeliverySource, now = new Date()): RefundEligibility {
  const absenceRefund = absenceRefundAt(order);
  if (!["paid", "waiting_payment", "pending"].includes(order.status)) return { eligible: false, blocked_reason: "Esta compra já está cancelada ou encerrada.", absence_refund_at: absenceRefund };
  if (order.status === "paid" && !order.delivered_at && !absenceRefund) return { eligible: false, blocked_reason: "Não foi possível verificar a etapa de entrega. Tente novamente.", absence_refund_at: null };
  return { eligible: true, blocked_reason: null, absence_refund_at: absenceRefund };
}