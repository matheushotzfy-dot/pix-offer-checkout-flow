import type { AdminData } from "@/lib/adminData";

export interface StoreSummary {
  paidCents: number;
  creditsPurchased: number;
  creditsConsumed: number;
  creditsRefunded: number;
  manualAdjust: number;
  balance: number;
  shipments: number;
  requests: number;
  successRate: number | null;
  lastShipmentAt: string | null;
}

/** Totais de uma conta a partir dos dados já carregados no admin. */
export function storeSummary(data: AdminData, storeId: string): StoreSummary {
  const paid = data.purchases.filter((p) => p.store_id === storeId && p.status === "paid");
  const tx = data.transactions.filter((t) => t.store_id === storeId);
  // Contagem vinda do servidor: a lista de rastreios do painel traz só os mais recentes.
  const stats = data.storeStats.find((s) => s.store_id === storeId);
  const logs = data.logs.filter((l) => l.store_id === storeId);
  const ok = logs.filter((l) => l.status === "success").length;
  const sumKind = (k: string) => tx.filter((t) => t.kind === k).reduce((a, t) => a + t.amount, 0);
  return {
    paidCents: paid.reduce((a, p) => a + p.amount_cents, 0),
    creditsPurchased: paid.reduce((a, p) => a + p.credits, 0),
    creditsConsumed: Math.abs(sumKind("consume")),
    creditsRefunded: sumKind("refund"),
    manualAdjust: sumKind("adjust"),
    balance: data.wallets.find((w) => w.store_id === storeId)?.balance ?? 0,
    shipments: stats?.total ?? 0,
    requests: logs.length,
    successRate: logs.length ? Math.round((ok / logs.length) * 100) : null,
    lastShipmentAt: stats?.last_order_at ?? null,
  };
}
