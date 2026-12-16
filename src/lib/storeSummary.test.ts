import { describe, expect, it } from "vitest";
import { storeSummary } from "./storeSummary";
import type { AdminData } from "./adminData";

const t = "2026-10-01T00:00:00Z";
const data: AdminData = {
  stores: [{ id: "a", name: "A", user_id: "u", created_at: t }],
  wallets: [{ store_id: "a", balance: 42 }, { store_id: "b", balance: 9 }],
  purchases: [
    { id: "1", store_id: "a", package_key: "p50", credits: 50, amount_cents: 6500, status: "paid", created_at: t },
    { id: "2", store_id: "a", package_key: "p100", credits: 100, amount_cents: 11500, status: "pending", created_at: t },
    { id: "3", store_id: "b", package_key: "p50", credits: 50, amount_cents: 6500, status: "paid", created_at: t },
  ],
  transactions: [
    { id: "x", store_id: "a", kind: "consume", amount: -1, note: null, created_at: t },
    { id: "y", store_id: "a", kind: "consume", amount: -1, note: null, created_at: t },
    { id: "z", store_id: "a", kind: "refund", amount: 1, note: null, created_at: t },
    { id: "w", store_id: "a", kind: "adjust", amount: 5, note: "bônus", created_at: t },
  ],
  shipments: [],
  storeStats: [{ store_id: "a", total: 7, today: 1, last_7_days: 3, last_30_days: 7, delivered: 2, cancelled: 1, credit_orders: 5, external_orders: 2, last_order_at: t }],
  daily: [],
  logs: [
    { id: "l1", store_id: "a", status: "success", error_message: null, created_at: t },
    { id: "l2", store_id: "a", status: "error", error_message: "x", created_at: t },
  ],
};

describe("storeSummary", () => {
  const s = storeSummary(data, "a");
  it("soma só PIX pagos da própria conta", () => { expect(s.paidCents).toBe(6500); expect(s.creditsPurchased).toBe(50); });
  it("conta créditos consumidos, devolvidos e ajustes", () => {
    expect(s.creditsConsumed).toBe(2); expect(s.creditsRefunded).toBe(1); expect(s.manualAdjust).toBe(5);
  });
  it("saldo e taxa de sucesso da conta", () => { expect(s.balance).toBe(42); expect(s.successRate).toBe(50); });
});
