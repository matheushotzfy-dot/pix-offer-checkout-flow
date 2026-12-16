// Reconciliação de uma compra com a VeoPag: consulta a cobrança na própria VeoPag
// e só credita com confirmação positiva. credit_purchase_paid é atômico e idempotente.
// deno-lint-ignore-file no-explicit-any
import { getDepositByExternalId, veopagConfirmsDeposit } from "./veopag-credits.ts";

export type SettleResult = "paid" | "already" | "pending" | "failed" | "not_found";

export async function settlePurchase(db: any, purchaseId: string): Promise<SettleResult> {
  const { data: p, error } = await db.from("credit_purchases")
    .select("id, amount_cents, status, provider_order_id").eq("id", purchaseId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!p) return "not_found";
  if (p.status === "paid") return "already";
  if (!p.provider_order_id) return "pending";

  const dep = await getDepositByExternalId(p.id);
  const st = typeof dep?.status === "string" ? dep.status.toUpperCase() : "";
  if (veopagConfirmsDeposit(dep, { transactionId: p.provider_order_id, externalId: p.id, amountCents: p.amount_cents })) {
    const { error: cErr } = await db.rpc("credit_purchase_paid", { p_purchase_id: p.id });
    if (cErr) throw new Error(cErr.message);
    return "paid";
  }
  if (st === "FAILED" && p.status === "pending" && dep?.transaction_id === p.provider_order_id) {
    await db.from("credit_purchases").update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", p.id).eq("status", "pending");
    return "failed";
  }
  return "pending";
}
