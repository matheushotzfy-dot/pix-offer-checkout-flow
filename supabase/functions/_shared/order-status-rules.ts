export function isPurchasedOrder(status: string, refundPreviousStatus?: string | null): boolean {
  return status === "paid" || status === "refunded" || (status === "canceled" && refundPreviousStatus === "paid");
}