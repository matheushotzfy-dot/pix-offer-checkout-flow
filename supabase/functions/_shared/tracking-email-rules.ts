/** Arrival/absence/refund have their own deduplicated delivery notices. */
export function shouldNotifyTrackingStep(key: string, lastKey?: string | null): boolean {
  return Boolean(key) && key !== lastKey && key !== "arrival" && key !== "refund" && !key.startsWith("fail");
}