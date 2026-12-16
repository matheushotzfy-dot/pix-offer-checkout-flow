import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Coins, CreditCard, Landmark, PackageCheck, Store, TrendingUp, Wallet, Webhook } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayKey, formatBRL, formatDateTime, formatInt, type AdminData } from "@/lib/adminData";
import { PERIODS, inRange, periodRange, revenueSeries, type Period } from "@/lib/adminPeriod";
import { Empty, KpiCard, Panel } from "./KpiCard";

const tooltipStyle = {
  background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))",
  borderRadius: 12, color: "hsl(var(--foreground))", fontSize: 12,
};
const PIX_LABEL: Record<string, string> = { paid: "Confirmado", pending: "Pendente" };

export const OverviewSection = ({ data }: { data: AdminData }) => {
  const [period, setPeriod] = useState<Period>("today");
  const periodLabel = PERIODS.find((p) => p.key === period)!.label.toLowerCase();

  const v = useMemo(() => {
    const r = periodRange(period);
    const within = <T extends { created_at: string }>(rows: T[]) => rows.filter((x) => inRange(x.created_at, r));
    const allPaid = data.purchases.filter((p) => p.status === "paid");
    const purchases = within(data.purchases);
    const paid = purchases.filter((p) => p.status === "paid");
    const revenue = paid.reduce((s, p) => s + p.amount_cents, 0);
    return {
      revenue, paidCount: paid.length,
      totalRevenue: allPaid.reduce((s, p) => s + p.amount_cents, 0),
      ticket: paid.length ? revenue / paid.length : 0,
      pending: purchases.filter((p) => p.status === "pending").length,
      creditsSold: paid.reduce((s, p) => s + p.credits, 0),
      consumed: within(data.transactions).filter((t) => t.kind === "consume").reduce((s, t) => s + Math.abs(t.amount), 0),
      newStores: within(data.stores).length,
      // Contagem por dia vinda do servidor (o painel não baixa todos os rastreios).
      ...data.daily.filter((d) => d.day >= dayKey(new Date(r.from).toISOString()) && d.day <= dayKey(new Date(r.to - 1).toISOString()))
        .reduce((acc, d) => ({ shipments: acc.shipments + d.credit_orders + d.external_orders, external: acc.external + d.external_orders }), { shipments: 0, external: 0 }),
      requests: within(data.logs).length,
      sales: purchases.filter((p) => p.status === "paid" || p.status === "pending"),
      series: revenueSeries(paid, period),
    };
  }, [data, period]);
  const storeName = useMemo(() => new Map(data.stores.map((s) => [s.id, s.name])), [data.stores]);
  const balance = data.wallets.reduce((s, w) => s + w.balance, 0);
  const topStores = useMemo(() => {
    const count = new Map(data.storeStats.map((s) => [s.store_id, s.total]));
    return data.stores.map((s) => ({ ...s, total: count.get(s.id) ?? 0 })).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [data]);
  const maxTop = Math.max(1, ...topStores.map((s) => s.total));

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Receita no período" value={formatBRL(v.revenue)} hint={`${formatInt(v.paidCount)} PIX confirmado(s)`} Icon={TrendingUp} />
        <KpiCard label="Ticket médio" value={formatBRL(v.ticket)} hint={`${formatInt(v.pending)} PIX pendente(s)`} Icon={CreditCard} tone="accent" />
        <KpiCard label="Créditos vendidos" value={formatInt(v.creditsSold)} hint={`${formatInt(v.consumed)} consumidos`} Icon={Coins} tone="warn" />
        <KpiCard label="Saldo em carteiras" value={formatInt(balance)} hint="créditos não usados, hoje" Icon={Wallet} tone="accent" />
        <KpiCard label="Contas" value={formatInt(data.stores.length)} hint={`${formatInt(v.newStores)} nova(s) no período`} Icon={Store} />
        <KpiCard label="Rastreios criados" value={formatInt(v.shipments)} hint={`${formatInt(v.shipments - v.external)} por crédito · ${formatInt(v.external)} sem crédito`} Icon={PackageCheck} tone="accent" />
        <KpiCard label="Requisições" value={formatInt(v.requests)} Icon={Webhook} />
        <KpiCard label="Receita total" value={formatBRL(v.totalRevenue)} hint="tudo o que já foi comprado" Icon={Landmark} />
      </div>

      <Panel title="Receita por dia">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={v.series} margin={{ left: -10, right: 8 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(x: number) => [x.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), "Receita"]} />
              <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#rev)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <Panel title={`Histórico de vendas (${v.sales.length})`} className="lg:col-span-3">
        {v.sales.length === 0 ? <Empty text={`Nenhum PIX gerado em ${periodLabel}.`} /> : (
          <ul className="-my-3 divide-y divide-border">
            {v.sales.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div className="min-w-0"><p className="truncate font-semibold">{storeName.get(p.store_id) ?? "Conta removida"}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(p.created_at)} · {formatInt(p.credits)} créditos</p></div>
                <div className="shrink-0 text-right"><p className="font-mono font-semibold">{formatBRL(p.amount_cents)}</p>
                  <p className={cn("text-xs font-semibold", p.status === "paid" ? "text-primary" : "text-muted-foreground")}>{PIX_LABEL[p.status]}</p></div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
        <Panel title="Contas mais ativas" className="lg:col-span-2">
          {topStores.length === 0 ? <Empty text="Nenhuma conta ainda." /> : (
            <ul className="space-y-4">
              {topStores.map((s) => (
                <li key={s.id}>
                  <div className="flex justify-between text-sm"><span className="truncate font-bold">{s.name}</span><span className="text-muted-foreground">{formatInt(s.total)}</span></div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(s.total / maxTop) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};
