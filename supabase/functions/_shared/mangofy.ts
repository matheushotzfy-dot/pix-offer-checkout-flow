// Mangofy helpers shared by generate-pix, mangofy-webhook and mangofy-test.
// Docs: https://app.mangofy.com.br/checkout/doc — headers Authorization (API key) + Store-Code.
export const MANGOFY_BASE = "https://checkout.mangofy.com.br/api/v1";

export function mangofyHeaders(apiKey: string, storeCode: string): Record<string, string> {
  return { Authorization: apiKey, "Store-Code": storeCode, "Content-Type": "application/json", Accept: "application/json" };
}

/** Maps Mangofy payment_status to the generic status understood by veopag-webhook. */
export function mangofyStatus(s: string | null | undefined): "COMPLETED" | "REFUNDED" | "FAILED" | "PENDING" {
  const st = String(s || "").toLowerCase();
  if (st === "approved") return "COMPLETED";
  if (["refunded", "partial_refunded", "charge_back"].includes(st)) return "REFUNDED";
  if (["refused", "canceled", "canceled_antifraud", "expired"].includes(st)) return "FAILED";
  return "PENDING";
}
