import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { printedKitMetrics } from "../../supabase/functions/_shared/printed-kit-metrics";

export interface MetricsFilters {
  from: string;
  to: string;
  offer?: string | null;
  utmSource?: string | null;
  state?: string | null;
}

export interface KpiValue { value: number; delta: number }

/** Pedidos agrupados por forma de frete escolhida no checkout. */
export interface ShippingBucket { orders: number; paid: number; revenue: number }

/** Agregado com lucro líquido (bruto − 5% − R$ 1,69) usado no bloco do kit de 6. */
export interface ProfitBucket {
  orders: number; paid: number; revenue: number; profit: number;
  ticket: number; profitPerOrder: number; conv: number;
}

export interface MetricsResponse {
  printedKits?: ReturnType<typeof printedKitMetrics>;
  kpis: {
    revenue: KpiValue; orders: KpiValue; ticket: KpiValue; pixGenerated: KpiValue;
    conv: KpiValue; revenueToday: KpiValue; ordersToday: KpiValue; refunds: KpiValue;
  };
  upsell: {
    impressions: number; adds: number; removes: number; submits: number; clickRate: number;
    ordersWith: number; ordersWithout: number; takeRate: number;
    paidWith: number; paidWithout: number; convWith: number; convWithout: number;
    ticketWith: number; ticketWithout: number; ticketLift: number;
    incrementalRevenue: number; revenueWith: number; revenueWithout: number;
  };
  /** Order bump do Kit Ritual Completo (R$ 29,99) na tela de dados. */
  kitBump: {
    dataSessions: number; seen: number; adds: number; removes: number;
    keptRate: number; clickRate: number;
    submits: number; abandons: number; formSubmitRate: number; abandonRate: number;
    submitRateWithKit: number; submitRateWithoutKit: number; submitRateLift: number;
    sessionsWithKit: number; sessionsWithoutKit: number;
    ordersWith: number; ordersWithout: number; takeRate: number;
    paidWith: number; paidWithout: number; convWith: number; convWithout: number;
    ticketWith: number; ticketWithout: number; ticketLift: number;
    incrementalRevenue: number; profit: number; revenueWith: number; revenueWithout: number;
  };
  /** Oferta relâmpago do Kit Ritual por R$ 19,99, exibida ao clicar em "Gerar PIX". */
  kitFlash: {
    impressions: number; adds: number; declines: number; clickRate: number;
    abandons: number; abandonRate: number; decisionRate: number;
    ordersWith: number; ordersWithout: number; takeRate: number;
    paidWith: number; paidWithout: number; convWith: number; convWithout: number;
    ticketWith: number; ticketWithout: number; ticketLift: number;
    incrementalRevenue: number; revenueWith: number; revenueWithout: number;
  };
  /** Oferta Dois — Spray Firminha R$ 19,99, exibida a quem marcou o kit de R$ 29,99. */
  sprayOffer: {
    impressions: number; adds: number; declines: number; abandons: number;
    abandonRate: number; decisionRate: number; clickRate: number;
    orders: number; paid: number; conv: number; revenue: number; profit: number;
  };
  /** Oferta pós-pagamento (Spray Firminha R$ 19,99), criada como pedido filho. */
  postsell: {
    impressions: number; adds: number; declines: number; abandons: number;
    abandonRate: number; decisionRate: number; clickRate: number;
    eligible: number; orders: number; paid: number; takeRate: number; conv: number;
    revenue: number; profit: number; ticketLift: number;
  };
  mega: {
    launchedAt: string | null; windowDays: number;
    orders: number; paid: number; revenue: number; profit: number; ticket: number; conv: number;
    shareOrders: number; shareRevenue: number; shareProfit: number;
    ticketOthers: number; convOthers: number; profitPerOrder: number; profitPerOrderOthers: number;
    ticketLift: number; profitLift: number;
    totalProfit: number; totalTicket: number; totalProfitPerOrder: number;
    before: ProfitBucket; after: ProfitBucket;
    beforeAfter: { ticketLift: number; profitPerOrderLift: number; profitLift: number; convLift: number };
  };
  shipping: {
    free: ShippingBucket; pac: ShippingBucket; sedex: ShippingBucket; unknown: ShippingBucket;
    totalOrders: number; totalPaid: number;
    sedexRate: number; sedexPaidRate: number; sedexRevenueExtra: number;
  };
  timeseries: Array<{ bucket: string; revenue: number; orders: number; pix: number }>;
  useHourly: boolean;
  byState: Array<{ key: string; revenue: number; orders: number }>;
  byCity: Array<{ key: string; revenue: number; orders: number; state: string }>;
  byOffer: Array<{ key: string; revenue: number; orders: number }>;
  byDevice: Array<{ key: string; revenue: number; orders: number }>;
  byOs: Array<{ key: string; revenue: number; orders: number }>;
  hourDow: Array<{ dow: number; hour: number; count: number; pix: number; paid: number; revenue: number }>;
  utmRanking: Array<{ key: string; revenue: number; orders: number; source: string; medium: string; campaign: string }>;
  funnel: Array<{ offer: string; pix: number; paid: number; revenue: number; conv: number }>;
  recentOrders: Array<{ id: string; name: string; state: string; city: string; offer: string; amount_cents: number; at: string; utm_source: string | null; utm_campaign: string | null }>;
  utmSources: string[];
  states: string[];
  totalRowsScanned: number;
}

export function useAdminMetrics(filters: MetricsFilters, enabled: boolean) {
  return useQuery<MetricsResponse>({
    queryKey: ["admin-metrics", filters],
    enabled,
    staleTime: 10_000,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    retry: 1,
    queryFn: async () => {
      // Garante um access token válido (renovando se preciso) antes de chamar a
      // função — sem isso a invocação pode sair sem Authorization e voltar 401.
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Entre novamente no painel.");
      const { data, error } = await supabase.functions.invoke("admin-metrics", {
        body: filters,
        headers: { Authorization: `Bearer ${token}` },
      });
      if (error) throw new Error(error.message);
      return data as MetricsResponse;
    },
  });
}
