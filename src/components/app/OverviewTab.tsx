import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Coins, Truck, Webhook, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { shipmentStatus } from "@/lib/adminData";
import type { Store } from "@/pages/Dashboard";

interface Stats {
  balance: number;
  total: number; today: number; week: number;
  shipmentsMonth: number;
  lastShipments: Array<{
    id: string;
    tracking_code: string;
    customer_name: string;
    address_city: string;
    address_state: string;
    status: string;
    created_at: string;
  }>;
}

const STATUS_LABEL: Record<string, string> = {
  posted: "Postado",
  in_transit: "Em trânsito",
  delivered: "Entregue",
  returned: "Devolvido",
};

const OverviewTab = ({ store, creditMode = true }: { store: Store; creditMode?: boolean }) => {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [walletRes, statsRes, lastRes] = await Promise.all([
        supabase.from("credit_wallets").select("balance").eq("store_id", store.id).maybeSingle(),
        supabase.rpc("store_order_summary"),
        supabase.rpc("store_orders", { p_limit: 5 }),
      ]);
      if (cancelled) return;
      setStats({
        balance: walletRes.data?.balance ?? 0,
        total: Number(statsRes.data?.[0]?.total ?? 0),
        today: Number(statsRes.data?.[0]?.today ?? 0),
        week: Number(statsRes.data?.[0]?.last_7_days ?? 0),
        shipmentsMonth: Number(statsRes.data?.[0]?.last_30_days ?? 0),
        lastShipments: (lastRes.data ?? []).map((o) => ({
          id: o.id, tracking_code: o.tracking_code, customer_name: o.customer_name, address_city: o.address_city,
          address_state: o.address_state, status: shipmentStatus(o), created_at: o.created_at,
        })),
      });
    })();
    return () => { cancelled = true; };
  }, [store.id]);

  const n = (v: number | undefined) => (stats && v !== undefined ? v.toLocaleString("pt-BR") : "…");
  const cards = [
    ...(creditMode ? [{ Icon: Coins, label: "Saldo de créditos", value: n(stats?.balance) }] : []),
    { Icon: Truck, label: "Rastreios hoje", value: n(stats?.today) },
    { Icon: TrendingUp, label: "Últimos 7 dias", value: n(stats?.week) },
    { Icon: TrendingUp, label: "Últimos 30 dias", value: n(stats?.shipmentsMonth) },
    { Icon: Webhook, label: "Total de rastreios", value: n(stats?.total) },
  ];

  return (
    <div className="space-y-8">
      <div className="overview-metrics grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-0">
        {cards.map(({ Icon, label, value }) => (
          <div key={label} className="overview-metric flex items-start gap-4 py-7 sm:px-7">
            <span className="h-10 w-10 rounded-full bg-cobalt-soft text-primary flex items-center justify-center shrink-0">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className="mt-2 font-pro font-extrabold text-3xl text-foreground tabular-nums">{value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="operation-section">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-ink flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" /> Últimos envios
          </h2>
          <Link to="/app?tab=shipments" className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
            Ver todos <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {!stats ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : stats.lastShipments.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-4 text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted/60"><Truck className="h-6 w-6 text-muted-foreground" /></span>
            <p className="text-sm font-semibold text-foreground">Seus envios aparecem aqui</p>
            <p className="mt-2 text-xs text-muted-foreground">Nenhum rastreio criado até o momento.</p>
            <Button asChild variant="outline" size="sm" className="mt-5"><Link to="/app?tab=webhook"><Webhook className="h-3.5 w-3.5" /> Configurar webhook</Link></Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {stats.lastShipments.map((s) => (
              <li key={s.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono font-bold text-sm text-ink">{s.tracking_code}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {s.customer_name} · {s.address_city}/{s.address_state}
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-cobalt-soft rounded-full px-2.5 py-1 shrink-0">
                  {STATUS_LABEL[s.status] ?? s.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default OverviewTab;
