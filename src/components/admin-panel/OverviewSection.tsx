import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Banknote, PackageCheck, RotateCcw, Route, Truck, Users } from "lucide-react";
import { buildSeries, formatBRL, formatDateTime, formatInt, rangeSeries, useAdminOverview, type AdminData } from "@/lib/adminData";
import { PERIODS, formatRange, inRange, parseDateRange, periodDates, rangeDays, rangeMs, type DateRange, type Period } from "@/lib/adminPeriod";
import { Empty, KpiCard, Panel } from "./KpiCard";
import { PeriodPicker } from "./PeriodPicker";

const tooltipStyle = {
  background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))",
  borderRadius: 12, color: "hsl(var(--foreground))", fontSize: 12,
};

export const OverviewSection = ({ data }: { data: AdminData }) => {
  const [params, setParams] = useSearchParams();
  // O período fica no endereço da página: datas escolhidas (de/ate) ou um período pronto (p).
  const customRange = parseDateRange(params.get("de"), params.get("ate"));
  const period: Period | null = customRange ? null : (PERIODS.find((p) => p.key === params.get("p"))?.key ?? "today");
  const range: DateRange = customRange ?? periodDates(period!);
  const periodLabel = period ? PERIODS.find((p) => p.key === period)!.label.toLowerCase() : formatRange(range);
  const update = (apply: (next: URLSearchParams) => void) => setParams((prev) => { const next = new URLSearchParams(prev); ["p", "de", "ate"].forEach((k) => next.delete(k)); apply(next); return next; }, { replace: true });

  const overview = useAdminOverview(range);
  const o = overview.data;
  const show = (value: number | undefined) => (value === undefined ? "…" : formatInt(value));

  const errors = useMemo(() => { const r = rangeMs(range); return data.logs.filter((l) => l.status === "error" && inRange(l.created_at, r)); }, [data.logs, range.from, range.to]);
  const total = useMemo(() => data.storeStats.reduce((a, s) => a + s.total, 0), [data.storeStats]);
  // Com 2 dias ou mais o gráfico acompanha o período escolhido; senão mostra os últimos 30 dias.
  const ranged = rangeDays(range) >= 2 && Boolean(o);
  const series = useMemo(() => (ranged ? rangeSeries(o!.daily, range.from, range.to) : buildSeries(data, 30)), [ranged, o, data, range.from, range.to]);
  const storeName = useMemo(() => new Map(data.stores.map((s) => [s.id, s.name])), [data.stores]);
  const top = (o?.top ?? []).map((t) => ({ ...t, name: storeName.get(t.store_id) ?? "Usuário removido" }));
  const maxTop = Math.max(1, ...top.map((s) => s.total));
  const active = data.stores.filter((s) => !s.deleted_at).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Mostrando dados de <strong className="text-foreground">{periodLabel}</strong></p>
        <PeriodPicker period={period} range={range} onPeriod={(p) => update((next) => { if (p !== "today") next.set("p", p); })} onRange={(r) => update((next) => { next.set("de", r.from); next.set("ate", r.to); })} />
      </div>
      {overview.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os números do período. Tente atualizar.</p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label="Rastreios no período" value={show(o?.shipments)} hint={`${show(o?.units)} unidades · ${formatInt(total)} desde o início`} Icon={Truck} />
        <KpiCard label="Valor dos pedidos" value={o ? formatBRL(o.amount_cents) : "…"} hint="soma informada pelas lojas" Icon={Banknote} tone="accent" />
        <KpiCard label="Em trânsito" value={show(o?.in_transit)} hint="dos rastreios do período" Icon={Route} tone="accent" />
        <KpiCard label="Entregues" value={show(o?.delivered)} hint="confirmados por vocês" Icon={PackageCheck} />
        <KpiCard label="Reembolsados" value={show(o?.refunded)} hint="dos rastreios do período" Icon={RotateCcw} tone="warn" />
        <KpiCard label="Pedidos recusados" value={show(o?.errors)} hint={`de ${show(o?.requests)} requisições`} Icon={AlertTriangle} tone="destructive" />
        <KpiCard label="Usuários ativos" value={formatInt(active)} hint={`${show(o?.new_users)} novo(s) no período · ${formatInt(data.stores.length - active)} desativado(s)`} Icon={Users} />
      </div>

      <Panel title={ranged ? `Rastreios criados por dia (${periodLabel})` : "Rastreios criados por dia (30 dias)"}>
        <div className="h-56 sm:h-64">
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
        <Panel title="Pedidos recusados mais recentes" className="lg:col-span-3">
          {errors.length === 0 ? <Empty text={`Nenhum pedido recusado recente em ${periodLabel}.`} /> : (
            <ul className="-my-3 divide-y divide-border">
              {errors.slice(0, 20).map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0"><p className="truncate font-semibold">{(l.store_id && storeName.get(l.store_id)) ?? "Usuário removido"}</p>
                    <p className="break-words text-xs text-muted-foreground">{l.error_message ?? "Erro"}</p></div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Usuários com mais rastreios no período" className="lg:col-span-2">
          {top.length === 0 ? <Empty text={o ? "Nenhum rastreio no período." : "Carregando…"} /> : (
            <ul className="space-y-4">
              {top.map((s) => (
                <li key={s.store_id}>
                  <div className="flex justify-between gap-3 text-sm"><span className="truncate font-bold">{s.name}</span><span className="text-muted-foreground">{formatInt(s.total)}</span></div>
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
