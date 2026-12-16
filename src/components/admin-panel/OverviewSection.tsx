import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, PackageCheck, RotateCcw, Truck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildSeries, dayKey, formatDateTime, formatInt, type AdminData } from "@/lib/adminData";
import { PERIODS, inRange, periodRange, type Period } from "@/lib/adminPeriod";
import { Empty, KpiCard, Panel } from "./KpiCard";

const tooltipStyle = {
  background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))",
  borderRadius: 12, color: "hsl(var(--foreground))", fontSize: 12,
};

export const OverviewSection = ({ data }: { data: AdminData }) => {
  const [period, setPeriod] = useState<Period>("today");
  const periodLabel = PERIODS.find((p) => p.key === period)!.label.toLowerCase();

  const v = useMemo(() => {
    const r = periodRange(period);
    const from = dayKey(new Date(r.from).toISOString()), to = dayKey(new Date(r.to - 1).toISOString());
    return {
      // Contagem por dia vinda do servidor (o painel não baixa todos os rastreios).
      shipments: data.daily.filter((d) => d.day >= from && d.day <= to).reduce((a, d) => a + d.total, 0),
      newUsers: data.stores.filter((s) => inRange(s.created_at, r)).length,
      errors: data.logs.filter((l) => l.status === "error" && inRange(l.created_at, r)),
    };
  }, [data, period]);
  const totals = useMemo(() => data.storeStats.reduce((a, s) => ({ total: a.total + s.total, delivered: a.delivered + s.delivered, refunded: a.refunded + s.cancelled }), { total: 0, delivered: 0, refunded: 0 }), [data.storeStats]);
  const series = useMemo(() => buildSeries(data, 30), [data]);
  const storeName = useMemo(() => new Map(data.stores.map((s) => [s.id, s.name])), [data.stores]);
  const topStores = useMemo(() => {
    const count = new Map(data.storeStats.map((s) => [s.store_id, s.total]));
    return data.stores.map((s) => ({ id: s.id, name: s.name, total: count.get(s.id) ?? 0 })).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [data]);
  const maxTop = Math.max(1, ...topStores.map((s) => s.total));
  const active = data.stores.filter((s) => !s.deleted_at).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Mostrando dados de <strong className="text-foreground">{periodLabel}</strong></p>
        <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <button key={p.key} onClick={() => setPeriod(p.key)} aria-pressed={period === p.key}
              className={cn("rounded-md px-3 py-1.5 text-xs font-bold", period === p.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="Rastreios no período" value={formatInt(v.shipments)} hint={`${formatInt(totals.total)} desde o início`} Icon={Truck} />
        <KpiCard label="Usuários ativos" value={formatInt(active)} hint={`${formatInt(v.newUsers)} novo(s) no período · ${formatInt(data.stores.length - active)} desativado(s)`} Icon={Users} tone="accent" />
        <KpiCard label="Entregues" value={formatInt(totals.delivered)} hint="confirmados por vocês" Icon={PackageCheck} />
        <KpiCard label="Reembolsados" value={formatInt(totals.refunded)} hint="cancelados ou devolvidos" Icon={RotateCcw} tone="warn" />
        <KpiCard label="Erros de envio" value={formatInt(v.errors.length)} hint="pedidos recusados no período" Icon={AlertTriangle} tone="destructive" />
      </div>

      <Panel title="Rastreios criados por dia (30 dias)">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ left: -10, right: 8 }}>
              <defs>
                <linearGradient id="ships" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(x: number) => [formatInt(x), "Rastreios"]} />
              <Area type="monotone" dataKey="shipments" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#ships)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Panel title={`Pedidos recusados (${v.errors.length})`} className="lg:col-span-3">
          {v.errors.length === 0 ? <Empty text={`Nenhum pedido recusado em ${periodLabel}.`} /> : (
            <ul className="-my-3 divide-y divide-border">
              {v.errors.slice(0, 20).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0"><p className="truncate font-semibold">{(l.store_id && storeName.get(l.store_id)) ?? "Usuário removido"}</p>
                    <p className="truncate text-xs text-muted-foreground">{l.error_message ?? "Erro"}</p></div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Usuários com mais rastreios" className="lg:col-span-2">
          {topStores.length === 0 ? <Empty text="Nenhum usuário ainda." /> : (
            <ul className="space-y-4">
              {topStores.map((s) => (
                <li key={s.id}>
                  <div className="flex justify-between text-sm"><span className="truncate font-bold">{s.name}</span><span className="text-muted-foreground">{formatInt(s.total)}</span></div>
                  <progress value={s.total} max={maxTop} aria-label={`Rastreios de ${s.name}`} className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary" />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};
