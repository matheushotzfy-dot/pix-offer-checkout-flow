export interface RefundIntakeSource {
  id: string; deadline_at: string; created_at: string; previous_status: string;
}
/** Public receipt is intentionally not an authoritative cancellation record. */
export function refundIntakeReceipt(intake: RefundIntakeSource) {
  return {
    id: intake.id, status: "requested" as const,
    deadline_at: intake.deadline_at, created_at: intake.created_at,
    previous_status: intake.previous_status, needs_approval: true as const,
  };
}