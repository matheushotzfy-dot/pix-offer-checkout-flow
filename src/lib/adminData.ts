import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AdminStore { id: string; name: string; user_id: string; created_at: string }
export interface AdminWallet { store_id: string; balance: number }
export interface AdminPurchase {
  id: string; store_id: string; package_key: string; credits: number;
  amount_cents: number; status: string; created_at: string;
}
export interface AdminTx { id: string; store_id: string; kind: string; amount: number; note: string | null; created_at: string }
export interface AdminShipment {
  id: string; store_id: string; tracking_code: string; product_name: string;
  customer_name: string; address_city: string; address_state: string;
  amount_cents: number | null; status: string; created_at: string; delivered_at: string | null;
}
export interface AdminLog { id: string; store_id: string | null; status: string; error_message: string | null; created_at: string }

/** Contagem de rastreios de uma loja, calculada no servidor. */
export interface AdminStoreStats {
  store_id: string; total: number; today: number; last_7_days: number; last_30_days: number;
  delivered: number; cancelled: number; credit_orders: number; external_orders: number; last_order_at: string | null;
}
/** Rastreios criados por dia (fuso de São Paulo), separados por forma de cobrança. */
export interface AdminDailyTrackings { day: string; credit_orders: number; external_orders: number }

/** Quantos rastreios recentes a lista do painel carrega; os totais vêm do servidor. */
export const RECENT_SHIPMENTS = 500;

export interface AdminData {
  storeStats: AdminStoreStats[];
  daily: AdminDailyTrackings[];
  stores: AdminStore[];
  wallets: AdminWallet[];
  purchases: AdminPurchase[];
  transactions: AdminTx[];
  shipments: AdminShipment[];
  logs: AdminLog[];
}

interface OrderRow {
  id: string; store_id: string | null; items: unknown; customer_name: string; address_city: string; address_state: string;
  amount_cents: number | null; status: string; created_at: string; delivered_at: string | null;
}

/** Resumo dos produtos enviados pela loja: "Tênis Runner Pro" ou "Tênis Runner Pro +2". */
export function productSummary(items: unknown): string {
  if (!Array.isArray(items) || items.length === 0) return "—";
  const first = (items[0] as { name?: unknown } | null)?.name;
  const name = typeof first === "string" && first.trim() ? first.trim() : "Produto";
  return items.length > 1 ? `${name} +${items.length - 1}` : name;
}

/** Situação exibida nos painéis, a partir do pedido real do rastreio. */
export function shipmentStatus(row: { status: string; delivered_at: string | null }): string {
  if (row.delivered_at) return "delivered";
  if (["cancelled", "canceled", "refunded"].includes(row.status)) return "returned";
  return "in_transit";
}

const toShipment = (o: OrderRow): AdminShipment => ({
  id: o.id, store_id: o.store_id ?? "", tracking_code: o.id.slice(0, 8).toUpperCase(), product_name: productSummary(o.items),
  customer_name: o.customer_name, address_city: o.address_city, address_state: o.address_state,
  amount_cents: o.amount_cents, status: shipmentStatus(o), created_at: o.created_at, delivered_at: o.delivered_at,
});

/** Busca no servidor por código, cliente, número do pedido da loja ou CPF (qualquer data). */
export const useAdminOrderSearch = (term: string) =>
  useQuery<AdminShipment[]>({
    queryKey: ["admin-order-search", term],
    enabled: term.length >= 3,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_search_orders", { p_term: term });
      if (error) throw new Error(error.message);
      return ((data ?? []) as OrderRow[]).map(toShipment);
    },
  });

const PAGE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Busca todas as linhas, página por página, sem teto de 1.000 registros. */
async function all<T>(page: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Carrega tudo o que o painel admin precisa; atualiza a cada 30s. */
export const useAdminData = (userId: string | null) =>
  useQuery<AdminData>({
    queryKey: ["admin-data", userId],
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [stores, wallets, purchases, transactions, shipments, logs, storeStats, daily] = await Promise.all([
        all<AdminStore>((a, b) => supabase.from("stores").select("id, name, user_id, created_at").order("created_at", { ascending: false }).order("id").range(a, b)),
        all<AdminWallet>((a, b) => supabase.from("credit_wallets").select("store_id, balance").order("store_id").range(a, b)),
        all<AdminPurchase>((a, b) => supabase.from("credit_purchases").select("id, store_id, package_key, credits, amount_cents, status, created_at").order("created_at", { ascending: false }).order("id").range(a, b)),
        all<AdminTx>((a, b) => supabase.from("credit_transactions").select("id, store_id, kind, amount, note, created_at").order("created_at", { ascending: false }).order("id").range(a, b)),
        // Só os rastreios mais recentes; as contagens por loja e por dia vêm agregadas do servidor.
        supabase.from("orders").select("id, store_id, items, customer_name, address_city, address_state, amount_cents, status, created_at, delivered_at").not("store_id", "is", null).order("created_at", { ascending: false }).order("id").range(0, RECENT_SHIPMENTS - 1)
          .then(({ data, error }) => { if (error) throw new Error(error.message); return ((data ?? []) as OrderRow[]).map(toShipment); }),
        all<AdminLog>((a, b) => supabase.from("webhook_logs").select("id, store_id, status, error_message, created_at").order("created_at", { ascending: false }).order("id").range(a, b)),
        supabase.rpc("admin_store_stats").then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return (data ?? []).map((r): AdminStoreStats => ({
            store_id: r.store_id, total: Number(r.total), today: Number(r.today), last_7_days: Number(r.last_7_days),
            last_30_days: Number(r.last_30_days), delivered: Number(r.delivered), cancelled: Number(r.cancelled),
            credit_orders: Number(r.credit_orders), external_orders: Number(r.external_orders), last_order_at: r.last_order_at,
          }));
        }),
        supabase.rpc("admin_daily_trackings", { p_days: 31 }).then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return (data ?? []).map((r): AdminDailyTrackings => ({ day: r.day, credit_orders: Number(r.credit_orders), external_orders: Number(r.external_orders) }));
        }),
      ]);
      return { stores, wallets, purchases, transactions, shipments, logs, storeStats, daily };
    },
  });

export const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const formatInt = (n: number) => n.toLocaleString("pt-BR");
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Chave de dia no fuso de São Paulo (YYYY-MM-DD). */
export const dayKey = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export interface DayPoint { day: string; label: string; revenue: number; shipments: number; errors: number }

/** Série diária dos últimos `days` dias: receita (R$), rastreios e erros. */
export function buildSeries(d: AdminData, days: number): DayPoint[] {
  const map = new Map<string, DayPoint>();
  for (let i = days - 1; i >= 0; i--) {
    const iso = new Date(Date.now() - i * 86_400_000).toISOString();
    const key = dayKey(iso);
    map.set(key, { day: key, label: key.slice(8, 10) + "/" + key.slice(5, 7), revenue: 0, shipments: 0, errors: 0 });
  }
  for (const p of d.purchases) if (p.status === "paid") { const pt = map.get(dayKey(p.created_at)); if (pt) pt.revenue += p.amount_cents / 100; }
  for (const s of d.daily) { const pt = map.get(s.day); if (pt) pt.shipments += s.credit_orders + s.external_orders; }
  for (const l of d.logs) if (l.status === "error") { const pt = map.get(dayKey(l.created_at)); if (pt) pt.errors += 1; }
  return [...map.values()];
}
