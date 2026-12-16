import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Usuário (seller) cadastrado pelo administrador: um cadastro com chave de API, sem login. */
export interface AdminStore {
  id: string; name: string; contact_name: string | null; contact_email: string | null; phone: string | null;
  api_key: string; created_at: string; deleted_at: string | null;
}
export type ShipmentState = "in_transit" | "delivered" | "returned";
/** Um produto do envio, como a loja mandou. */
export interface ShipmentItem { name: string; quantity: number; image_url: string | null }
export interface AdminShipment {
  /** Produtos do envio com foto; ausente em listas antigas que só trazem o resumo. */
  items?: ShipmentItem[];
  id: string; store_id: string; tracking_code: string; external_reference: string | null; product_name: string;
  quantity: number; customer_name: string; address_city: string; address_state: string;
  amount_cents: number | null; status: ShipmentState; created_at: string; delivered_at: string | null;
  /** Situação da devolução, quando existe: requested/processing = a pagar, completed = paga. */
  refund_status: string | null;
}
export interface AdminLog { id: string; store_id: string | null; status: string; error_message: string | null; created_at: string }

/** Contagem de rastreios de um usuário, calculada no servidor. */
export interface AdminStoreStats {
  store_id: string; total: number; today: number; last_7_days: number; last_30_days: number;
  delivered: number; cancelled: number; last_order_at: string | null;
}
/** Rastreios criados por dia (fuso de São Paulo). */
export interface AdminDailyTrackings { day: string; total: number }

/** Quantas requisições recentes o painel carrega. */
export const RECENT_LOGS = 500;
export const ORDERS_PAGE = 50;

export interface AdminData {
  storeStats: AdminStoreStats[];
  daily: AdminDailyTrackings[];
  stores: AdminStore[];
  logs: AdminLog[];
}

interface OrderRow {
  id: string; store_id: string | null; items: unknown; customer_name: string; address_city: string; address_state: string;
  amount_cents: number | null; status: string; created_at: string; delivered_at: string | null;
  external_reference?: string | null; quantity?: number | null; refund_status?: string | null;
}

/** Resumo dos produtos enviados pela loja: "Tênis Runner Pro" ou "Tênis Runner Pro +2". */
export function productSummary(items: unknown): string {
  if (!Array.isArray(items) || items.length === 0) return "—";
  const first = (items[0] as { name?: unknown } | null)?.name;
  const name = typeof first === "string" && first.trim() ? first.trim() : "Produto";
  return items.length > 1 ? `${name} +${items.length - 1}` : name;
}

/** Produtos do envio com nome, quantidade e foto (só fotos https). */
export function shipmentItems(items: unknown): ShipmentItem[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((raw): ShipmentItem[] => {
    const item = raw as { name?: unknown; quantity?: unknown; image_url?: unknown } | null;
    if (!item || typeof item !== "object") return [];
    const q = Number(item.quantity);
    const image = typeof item.image_url === "string" && /^https:\/\//i.test(item.image_url.trim()) ? item.image_url.trim() : null;
    return [{ name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : "Produto", quantity: Number.isFinite(q) && q > 0 ? q : 1, image_url: image }];
  });
}

/** Soma das unidades do pedido, para buscas que não devolvem a quantidade pronta. */
export function itemsQuantity(items: unknown): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum: number, item) => {
    const q = Number((item as { quantity?: unknown } | null)?.quantity);
    return sum + (Number.isFinite(q) && q > 0 ? q : 0);
  }, 0);
}

/** Situação exibida no painel, a partir do pedido real do rastreio. */
export function shipmentStatus(row: { status: string; delivered_at: string | null }): ShipmentState {
  // Reembolso emitido prevalece, mesmo que a entrega tenha sido registrada antes.
  if (["cancelled", "canceled", "refunded"].includes(row.status)) return "returned";
  if (row.delivered_at) return "delivered";
  return "in_transit";
}

const toShipment = (o: OrderRow): AdminShipment => ({
  id: o.id, store_id: o.store_id ?? "", tracking_code: o.id.slice(0, 8).toUpperCase(), external_reference: o.external_reference ?? null,
  items: shipmentItems(o.items), product_name: productSummary(o.items), quantity: o.quantity ?? itemsQuantity(o.items),
  customer_name: o.customer_name, address_city: o.address_city, address_state: o.address_state,
  amount_cents: o.amount_cents, status: shipmentStatus(o), created_at: o.created_at, delivered_at: o.delivered_at,
  refund_status: o.refund_status ?? null,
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

export interface OrdersFilter { storeId?: string | null; status?: ShipmentState | null; enabled?: boolean }

/** Envios de um usuário (ou de todos), página por página, direto do servidor. */
export const useAdminOrders = ({ storeId = null, status = null, enabled = true }: OrdersFilter) =>
  useInfiniteQuery({
    queryKey: ["admin-orders", storeId, status],
    enabled,
    staleTime: 15_000,
    initialPageParam: null as { at: string; id: string } | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc("admin_client_orders", {
        p_store_id: storeId ?? undefined, p_status: status ?? undefined,
        p_before: pageParam?.at, p_before_id: pageParam?.id, p_limit: ORDERS_PAGE,
      });
      if (error) throw new Error(error.message);
      return ((data ?? []) as OrderRow[]).map(toShipment);
    },
    getNextPageParam: (last) => {
      const tail = last[last.length - 1];
      return last.length < ORDERS_PAGE || !tail ? undefined : { at: tail.created_at, id: tail.id };
    },
  });

/** Chaves que mudam quando um envio é entregue ou reembolsado. */
export const ORDER_QUERY_KEYS = ["admin-orders", "admin-order-search", "admin-data", "admin-refunds", "admin-sales"] as const;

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

/** Carrega o que o painel admin precisa; atualiza a cada 30s. */
export const useAdminData = (userId: string | null) =>
  useQuery<AdminData>({
    queryKey: ["admin-data", userId],
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [stores, logs, storeStats, daily] = await Promise.all([
        all<AdminStore>((a, b) => supabase.from("stores").select("id, name, contact_name, contact_email, phone, api_key, created_at, deleted_at").order("created_at", { ascending: false }).order("id").range(a, b)),
        supabase.from("webhook_logs").select("id, store_id, status, error_message, created_at").order("created_at", { ascending: false }).order("id").range(0, RECENT_LOGS - 1)
          .then(({ data, error }) => { if (error) throw new Error(error.message); return (data ?? []) as AdminLog[]; }),
        supabase.rpc("admin_store_stats").then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return (data ?? []).map((r): AdminStoreStats => ({
            store_id: r.store_id, total: Number(r.total), today: Number(r.today), last_7_days: Number(r.last_7_days),
            last_30_days: Number(r.last_30_days), delivered: Number(r.delivered), cancelled: Number(r.cancelled), last_order_at: r.last_order_at,
          }));
        }),
        supabase.rpc("admin_daily_trackings", { p_days: 31 }).then(({ data, error }) => {
          if (error) throw new Error(error.message);
          return (data ?? []).map((r): AdminDailyTrackings => ({ day: r.day, total: Number(r.credit_orders) + Number(r.external_orders) }));
        }),
      ]);
      return { stores, logs, storeStats, daily };
    },
  });

export interface DayPoint { day: string; label: string; shipments: number }

/** Resumo de um intervalo de datas, calculado no servidor sobre todos os rastreios. */
export interface AdminOverview {
  shipments: number; units: number; amount_cents: number; delivered: number; refunded: number; in_transit: number;
  errors: number; requests: number; new_users: number; daily: AdminDailyTrackings[]; top: { store_id: string; total: number }[];
}
/** Ficha de um usuário: totais, requisições, envios recentes e produtos mais enviados. */
export interface ClientSummary {
  total: number; units: number; amount_cents: number; today: number; last_7_days: number; last_30_days: number;
  refunded: number; delivered: number; in_transit: number; first_order_at: string | null; last_order_at: string | null;
  requests_ok: number; requests_error: number; last_request_at: string | null;
  daily: AdminDailyTrackings[]; products: { name: string; image_url: string | null; units: number; orders: number }[];
}
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const list = <T,>(v: unknown, map: (row: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.map((row) => map((row ?? {}) as Record<string, unknown>)) : []);
const dailyRows = (v: unknown) => list(v, (r): AdminDailyTrackings => ({ day: String(r.day ?? ""), total: n(r.total) }));

/** Números do painel para o intervalo de datas escolhido. */
export const useAdminOverview = (range: { from: string; to: string }, enabled = true) =>
  useQuery<AdminOverview>({
    queryKey: ["admin-data", "overview", range.from, range.to],
    enabled, staleTime: 15_000, refetchInterval: 30_000, placeholderData: (previous) => previous,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_overview", { p_from: range.from, p_to: range.to });
      if (error) throw new Error(error.message);
      const o = (data ?? {}) as Record<string, unknown>;
      return {
        shipments: n(o.shipments), units: n(o.units), amount_cents: n(o.amount_cents), delivered: n(o.delivered), refunded: n(o.refunded),
        in_transit: n(o.in_transit), errors: n(o.errors), requests: n(o.requests), new_users: n(o.new_users), daily: dailyRows(o.daily),
        top: list(o.top, (r) => ({ store_id: String(r.store_id ?? ""), total: n(r.total) })),
      };
    },
  });

export const useClientSummary = (storeId: string | null) =>
  useQuery<ClientSummary>({
    queryKey: ["admin-data", "client", storeId],
    enabled: Boolean(storeId), staleTime: 15_000, refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_client_summary", { p_store_id: storeId! });
      if (error) throw new Error(error.message);
      const o = (data ?? {}) as Record<string, unknown>;
      const iso = (v: unknown) => (typeof v === "string" && v ? v : null);
      return {
        total: n(o.total), units: n(o.units), amount_cents: n(o.amount_cents), today: n(o.today), last_7_days: n(o.last_7_days), last_30_days: n(o.last_30_days),
        refunded: n(o.refunded), delivered: n(o.delivered), in_transit: n(o.in_transit), first_order_at: iso(o.first_order_at), last_order_at: iso(o.last_order_at),
        requests_ok: n(o.requests_ok), requests_error: n(o.requests_error), last_request_at: iso(o.last_request_at), daily: dailyRows(o.daily),
        products: list(o.products, (r) => ({ name: String(r.name ?? "Produto"), image_url: iso(r.image_url), units: n(r.units), orders: n(r.orders) })),
      };
    },
  });

/** As requisições mais recentes de um usuário (o resumo geral só guarda as últimas de todos). */
export const useClientLogs = (storeId: string) =>
  useQuery<AdminLog[]>({
    queryKey: ["admin-data", "client-logs", storeId],
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("webhook_logs").select("id, store_id, status, error_message, created_at")
        .eq("store_id", storeId).order("created_at", { ascending: false }).order("id").range(0, 199);
      if (error) throw new Error(error.message);
      return (data ?? []) as AdminLog[];
    },
  });

/** Série diária entre dois dias (inclusive), com zero nos dias sem rastreio. */
export function rangeSeries(daily: AdminDailyTrackings[], from: string, to: string): DayPoint[] {
  const totals = new Map(daily.map((d) => [d.day, d.total]));
  const points: DayPoint[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end && points.length < 800; t += 86_400_000) {
    const key = new Date(t).toISOString().slice(0, 10);
    points.push({ day: key, label: `${key.slice(8, 10)}/${key.slice(5, 7)}`, shipments: totals.get(key) ?? 0 });
  }
  return points;
}

export const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const formatInt = (n: number) => n.toLocaleString("pt-BR");
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
/** (11) 99999-8888 a partir dos dígitos guardados. */
export const formatPhone = (digits: string | null) => {
  if (!digits) return "—";
  const d = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  return d.length < 10 ? digits : `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
};

/** Chave de dia no fuso de São Paulo (YYYY-MM-DD). */
export const dayKey = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Série diária dos últimos `days` dias de rastreios criados. */
export function buildSeries(d: Pick<AdminData, "daily">, days: number, now = Date.now()): DayPoint[] {
  const map = new Map<string, DayPoint>();
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKey(new Date(now - i * 86_400_000).toISOString());
    map.set(key, { day: key, label: key.slice(8, 10) + "/" + key.slice(5, 7), shipments: 0 });
  }
  for (const s of d.daily) { const pt = map.get(s.day); if (pt) pt.shipments += s.total; }
  return [...map.values()];
}
