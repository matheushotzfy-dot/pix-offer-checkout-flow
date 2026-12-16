export function canSendOrderConfirmation(order: { status: string; is_test?: boolean }, hasTestRecipient: boolean): boolean {
  return order.status === "paid" && (!order.is_test || hasTestRecipient);
}