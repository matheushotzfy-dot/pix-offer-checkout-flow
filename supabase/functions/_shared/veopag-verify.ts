export interface VeoDeposit {
  transaction_id?: unknown; external_id?: unknown; amount?: unknown; status?: unknown;
}

/** Só confirma com evidência completa da VeoPag: status COMPLETED, IDs e valor exato. */
export function veopagConfirmsDeposit(
  deposit: VeoDeposit | null | undefined,
  expected: { transactionId: string; externalId: string; amountCents: number },
): boolean {
  if (!deposit || typeof deposit !== "object") return false;
  const status = typeof deposit.status === "string" ? deposit.status.toUpperCase() : "";
  const amount = typeof deposit.amount === "number" ? deposit.amount
    : typeof deposit.amount === "string" && deposit.amount.trim() !== "" ? Number(deposit.amount) : NaN;
  return status === "COMPLETED" &&
    deposit.transaction_id === expected.transactionId &&
    deposit.external_id === expected.externalId &&
    Number.isFinite(amount) && Math.round(amount * 100) === expected.amountCents;
}
