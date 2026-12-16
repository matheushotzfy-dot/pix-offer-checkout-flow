import { buildTimeline, toBrasilia, type TimelineStep } from "./tracking-timeline.ts";
import { getHubsForState } from "./logistics-hubs.ts";

export function wallClockInstant(date: Date): string {
  return new Date(date.getTime() + 3 * 3600_000).toISOString();
}
export function canIssueAbsenceRefund(status: string, deliveredAt: string | null | undefined, dueAt: string, now = new Date()): boolean {
  const due = new Date(dueAt).getTime();
  return status === "paid" && !deliveredAt && Number.isFinite(due) && now.getTime() >= due;
}
/** Only an actual request may be described as issued; only an admin confirms delivery. */
export function deliveryTimeline(paidAt: string, city: string, state: string, deliveredAt?: string | null, now = new Date()): TimelineStep[] {
  const cutoff = toBrasilia(deliveredAt ? new Date(deliveredAt) : now);
  const steps = buildTimeline(paidAt, city, state, getHubsForState(state))
    .filter(step => step.date <= cutoff && step.key !== "refund" && (!deliveredAt || !step.key.startsWith("fail") || step.date < cutoff));
  if (deliveredAt) steps.push({ key: "delivered", title: "Pedido entregue", detail: `${city}/${state} · Recebimento confirmado pela equipe`, date: cutoff, kind: "ok" });
  return steps;
}
export function deliveryDateLabel(step: { key: string; date: Date }): string {
  const date = step.date;
  const day = `${String(date.getUTCDate()).padStart(2,"0")}/${String(date.getUTCMonth()+1).padStart(2,"0")}/${date.getUTCFullYear()}`;
  return /^(out|fail)/.test(step.key) ? day : `${day} · ${String(date.getUTCHours()).padStart(2,"0")}:${String(date.getUTCMinutes()).padStart(2,"0")}`;
}
