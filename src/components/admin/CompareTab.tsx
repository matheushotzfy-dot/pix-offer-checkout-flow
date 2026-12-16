import { useMemo, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  ArrowRight, DollarSign, ShoppingCart, Receipt, QrCode, Percent, AlertTriangle,
  TrendingUp, TrendingDown, RefreshCw, Loader2, GitCompareArrows,
} from "lucide-react";
import { useAdminMetrics, type MetricsFilters, type MetricsResponse } from "@/hooks/useAdminMetrics";
import { brl, brlCompact, pct, signedPct, brtDate, brtDateFull, offerLabel } from "@/lib/admin/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  buildComparePreset, brtDayInputToIso, isoToBrtDayInput,
  type ComparePreset,
} from "@/lib/admin/periods";

const PRESETS: { value: ComparePreset; label: string }[] = [
  { value: "today_vs_yesterday", label: "Hoje vs. Ontem" },
  { value: "this_week_vs_last",  label: "Esta semana vs. semana passada" },
  { value: "last_7_vs_prev_7",   label: "Últimos 7d vs. 7d anteriores" },
  { value: "this_month_vs_last", label: "Este mês vs. mês passado" },
  { value: "last_30_vs_prev_30", label: "Últimos 30d vs. 30d anteriores" },
  { value: "custom",             label: "Personalizado" },
];

const delta = (a: number, b: number) => (b > 0 ? (a - b) / b : a > 0 ? 1 : 0);

interface KpiRowProps {
  label: string;
  icon: React.ElementType;
  a: number;
  b: number;
  fmt: (n: number) => string;
}

const CompareKpi = ({ label, icon: Icon, a, b, fmt }: KpiRowProps) => {
  const d = delta(a, b);
  const positive = d >= 0;
  return (
    <div className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
      <div className="flex items-center gap-2 mb-3">
        <div className="h-8 w-8 rounded-lg bg-cobalt-soft flex items-center justify-center">
          <Icon className="h-4 w-4 text-cobalt-shadow" />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">{label}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wider text-cobalt">A</p>
          <p className="font-display text-xl text-ink tracking-tight truncate">{fmt(a)}</p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wider text-stone">B</p>
          <p className="font-display text-xl text-stone tracking-tight truncate">{fmt(b)}</p>
        </div>
      </div>
      <div className={cn(
        "mt-2 inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full",
        positive ? "bg-cobalt/10 text-cobalt-shadow" : "bg-destructive/10 text-destructive",
      )}>
        {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
        {signedPct(d)} <span className="text-stone font-normal ml-1">A vs B</span>
      </div>
    </div>
  );
};

const BRT_OFFSET_MS = 3 * 3600_000;

// Os buckets vêm em horário de Brasília ("YYYY-MM-DD" ou "YYYY-MM-DDTHH:00").
const bucketToBrtMs = (bucket: string) =>
  Date.parse(bucket.length === 10 ? `${bucket}T00:00:00Z` : `${bucket}:00Z`);

/**
 * Alinha as duas séries pela POSIÇÃO REAL dentro de cada janela (hora 0 / dia 1),
 * preenchendo com zero os buckets sem venda.
 *
 * Antes o alinhamento era feito pelo índice do array — e como a API só devolve
 * buckets que tiveram movimento, "Hoje vs. Ontem" empilhava as horas de ontem
 * em cima das primeiras horas de hoje, dando a impressão de que tudo era de ontem.
 */
const buildAlignedSeries = (
  a: MetricsResponse["timeseries"],
  b: MetricsResponse["timeseries"],
  aFrom: string,
  bFrom: string,
  useHourly: boolean,
) => {
  const unit = useHourly ? 3600_000 : 86_400_000;
  const floorStart = (iso: string) => Math.floor((new Date(iso).getTime() - BRT_OFFSET_MS) / unit) * unit;
  const aStart = floorStart(aFrom);
  const bStart = floorStart(bFrom);

  type Slot = { bucket: string; revenue: number; orders: number };
  const index = (series: MetricsResponse["timeseries"], start: number) => {
    const m = new Map<number, Slot>();
    for (const p of series) {
      const offset = Math.round((bucketToBrtMs(p.bucket) - start) / unit);
      if (offset < 0) continue;
      const cur = m.get(offset);
      if (cur) { cur.revenue += p.revenue; cur.orders += p.orders; }
      else m.set(offset, { bucket: p.bucket, revenue: p.revenue, orders: p.orders });
    }
    return m;
  };

  const aMap = index(a, aStart);
  const bMap = index(b, bStart);
  const maxOffset = Math.max(0, ...aMap.keys(), ...bMap.keys());

  return Array.from({ length: maxOffset + 1 }, (_, i) => ({
    idx: i + 1,
    aBucket: aMap.get(i)?.bucket,
    bBucket: bMap.get(i)?.bucket,
    revenueA: aMap.get(i)?.revenue ?? 0,
    revenueB: bMap.get(i)?.revenue ?? 0,
    ordersA: aMap.get(i)?.orders ?? 0,
    ordersB: bMap.get(i)?.orders ?? 0,
  }));
};

const rangeLabel = (from: string, to: string) => `${brtDateFull(from)} → ${brtDateFull(to)}`;

const CompareTab = () => {
  const [preset, setPreset] = useState<ComparePreset>("this_week_vs_last");
  const initial = useMemo(() => buildComparePreset("this_week_vs_last"), []);
  const [aFromDay, setAFromDay] = useState(isoToBrtDayInput(initial.a.from));
  const [aToDay, setAToDay]     = useState(isoToBrtDayInput(initial.a.to));
  const [bFromDay, setBFromDay] = useState(isoToBrtDayInput(initial.b.from));
  const [bToDay, setBToDay]     = useState(isoToBrtDayInput(initial.b.to));

  const ranges = useMemo(() => {
    if (preset === "custom") {
      return {
        a: {
          from: brtDayInputToIso(aFromDay, false),
          to: brtDayInputToIso(aToDay, true),
          label: "Período A",
        },
        b: {
          from: brtDayInputToIso(bFromDay, false),
          to: brtDayInputToIso(bToDay, true),
          label: "Período B",
        },
      };
    }
    return buildComparePreset(preset);
  }, [preset, aFromDay, aToDay, bFromDay, bToDay]);

  const filtersA: MetricsFilters = useMemo(
    () => ({ from: ranges.a.from, to: ranges.a.to }),
    [ranges.a.from, ranges.a.to],
  );
  const filtersB: MetricsFilters = useMemo(
    () => ({ from: ranges.b.from, to: ranges.b.to }),
    [ranges.b.from, ranges.b.to],
  );

  const qA = useAdminMetrics(filtersA, true);
  const qB = useAdminMetrics(filtersB, true);

  const dataA = qA.data;
  const dataB = qB.data;
  const isLoading = qA.isLoading || qB.isLoading;
  const isFetching = qA.isFetching || qB.isFetching;
  const error = qA.error || qB.error;

  const refetchAll = () => { qA.refetch(); qB.refetch(); };

  const series = useMemo(
    () => (dataA && dataB
      ? buildAlignedSeries(dataA.timeseries, dataB.timeseries, ranges.a.from, ranges.b.from, dataA.useHourly || dataB.useHourly)
      : []),
    [dataA, dataB, ranges.a.from, ranges.b.from],
  );

  // Combined offer table (union of keys)
  const offerRows = useMemo(() => {
    if (!dataA || !dataB) return [];
    const keys = new Set<string>([
      ...dataA.byOffer.map((o) => o.key),
      ...dataB.byOffer.map((o) => o.key),
    ]);
    return Array.from(keys).map((k) => {
      const a = dataA.byOffer.find((o) => o.key === k) || { revenue: 0, orders: 0 };
      const b = dataB.byOffer.find((o) => o.key === k) || { revenue: 0, orders: 0 };
      return { key: k, a, b, dRev: delta(a.revenue, b.revenue), dOrd: delta(a.orders, b.orders) };
    }).sort((x, y) => y.a.revenue - x.a.revenue);
  }, [dataA, dataB]);

  // Combined UF table (top by A revenue)
  const stateRows = useMemo(() => {
    if (!dataA || !dataB) return [];
    const keys = new Set<string>([
      ...dataA.byState.map((s) => s.key),
      ...dataB.byState.map((s) => s.key),
    ]);
    const merged = Array.from(keys).map((k) => {
      const a = dataA.byState.find((s) => s.key === k) || { revenue: 0, orders: 0 };
      const b = dataB.byState.find((s) => s.key === k) || { revenue: 0, orders: 0 };
      return { key: k, a, b, dRev: delta(a.revenue, b.revenue) };
    });
    return merged.sort((x, y) => (y.a.revenue + y.b.revenue) - (x.a.revenue + x.b.revenue)).slice(0, 12);
  }, [dataA, dataB]);

  // Combined UTM sources
  const utmRows = useMemo(() => {
    if (!dataA || !dataB) return [];
    const bySourceA = new Map<string, { revenue: number; orders: number }>();
    const bySourceB = new Map<string, { revenue: number; orders: number }>();
    for (const u of dataA.utmRanking) {
      const cur = bySourceA.get(u.source) || { revenue: 0, orders: 0 };
      cur.revenue += u.revenue; cur.orders += u.orders; bySourceA.set(u.source, cur);
    }
    for (const u of dataB.utmRanking) {
      const cur = bySourceB.get(u.source) || { revenue: 0, orders: 0 };
      cur.revenue += u.revenue; cur.orders += u.orders; bySourceB.set(u.source, cur);
    }
    const keys = new Set<string>([...bySourceA.keys(), ...bySourceB.keys()]);
    return Array.from(keys).map((k) => {
      const a = bySourceA.get(k) || { revenue: 0, orders: 0 };
      const b = bySourceB.get(k) || { revenue: 0, orders: 0 };
      return { key: k, a, b, dRev: delta(a.revenue, b.revenue) };
    }).sort((x, y) => (y.a.revenue + y.b.revenue) - (x.a.revenue + x.b.revenue)).slice(0, 15);
  }, [dataA, dataB]);

  if (error) {
    return (
      <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-2xl p-4">
        Erro ao carregar comparação: {(error as Error).message}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + preset */}
      <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
        <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone flex items-center gap-1.5">
              <GitCompareArrows className="h-3.5 w-3.5 text-cobalt" /> Análise comparativa
            </p>
            <h3 className="font-display text-2xl tracking-tight text-ink mt-1">
              Compare dois períodos lado a lado
            </h3>
            <p className="text-xs text-stone mt-1">Todos os cortes de data em horário de Brasília (BRT).</p>
          </div>
          <button
            onClick={refetchAll}
            className="h-10 px-4 rounded-xl bg-ink text-background font-sans font-bold text-sm flex items-center gap-2 hover:bg-ink/90 transition"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} /> Atualizar
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Preset</p>
            <Select value={preset} onValueChange={(v) => setPreset(v as ComparePreset)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2 text-xs text-stone">
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-cobalt mb-1">Período A</p>
              <div className="h-10 flex items-center px-3 rounded-xl bg-cobalt-soft border border-cobalt/20 font-mono truncate">
                {rangeLabel(ranges.a.from, ranges.a.to)}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-stone mb-3" />
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Período B</p>
              <div className="h-10 flex items-center px-3 rounded-xl bg-surface-soft border border-ink/10 font-mono truncate">
                {rangeLabel(ranges.b.from, ranges.b.to)}
              </div>
            </div>
          </div>
        </div>

        {preset === "custom" && (
          <div className="grid md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-ink/10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-cobalt mb-1">A — de</p>
              <Input type="date" value={aFromDay} onChange={(e) => setAFromDay(e.target.value)} className="h-10 bg-card border-ink/15" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-cobalt mb-1">A — até</p>
              <Input type="date" value={aToDay} onChange={(e) => setAToDay(e.target.value)} className="h-10 bg-card border-ink/15" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">B — de</p>
              <Input type="date" value={bFromDay} onChange={(e) => setBFromDay(e.target.value)} className="h-10 bg-card border-ink/15" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">B — até</p>
              <Input type="date" value={bToDay} onChange={(e) => setBToDay(e.target.value)} className="h-10 bg-card border-ink/15" />
            </div>
          </div>
        )}
      </div>

      {isLoading || !dataA || !dataB ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        </div>
      ) : (
        <>
          {/* KPI comparisons */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <CompareKpi label="Receita paga"     icon={DollarSign}     a={dataA.kpis.revenue.value}      b={dataB.kpis.revenue.value}      fmt={brl} />
            <CompareKpi label="Pedidos pagos"    icon={ShoppingCart}   a={dataA.kpis.orders.value}       b={dataB.kpis.orders.value}       fmt={(n) => String(n)} />
            <CompareKpi label="Ticket médio"     icon={Receipt}        a={dataA.kpis.ticket.value}       b={dataB.kpis.ticket.value}       fmt={brl} />
            <CompareKpi label="PIX gerados"      icon={QrCode}         a={dataA.kpis.pixGenerated.value} b={dataB.kpis.pixGenerated.value} fmt={(n) => String(n)} />
            <CompareKpi label="Conversão PIX→Pago" icon={Percent}      a={dataA.kpis.conv.value}         b={dataB.kpis.conv.value}         fmt={(n) => pct(n)} />
            <CompareKpi label="Reembolsos/falhas" icon={AlertTriangle} a={dataA.kpis.refunds.value}      b={dataB.kpis.refunds.value}      fmt={(n) => String(n)} />
          </div>

          {/* Overlay chart */}
          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4 flex items-start justify-between flex-wrap gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Receita ao longo do período</p>
                <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Sobreposição A vs B</h3>
              </div>
              <div className="flex gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-cobalt" /> {ranges.a.label}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-lilac" /> {ranges.b.label}</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={series}>
                <defs>
                  <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--cobalt))" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="hsl(var(--cobalt))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gB" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--lilac))" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(var(--lilac))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--ink) / 0.08)" />
                <XAxis
                  dataKey="idx"
                  tick={{ fontSize: 11, fill: "hsl(var(--stone))" }}
                  tickFormatter={(v: number) => (dataA.useHourly ? `${v - 1}h` : `d${v}`)}
                />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--stone))" }} tickFormatter={(v: number) => brlCompact(v)} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }}
                  formatter={(v: number, name: string) => [brl(v), name === "revenueA" ? ranges.a.label : ranges.b.label]}
                  labelFormatter={(_, payload) => {
                    const p = Array.isArray(payload) ? payload[0]?.payload : null;
                    if (!p) return "";
                    return `A: ${p.aBucket ? brtDate(p.aBucket) : "—"}  ·  B: ${p.bBucket ? brtDate(p.bBucket) : "—"}`;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="revenueA" name={ranges.a.label} stroke="hsl(var(--cobalt))" fill="url(#gA)" strokeWidth={2} />
                <Area type="monotone" dataKey="revenueB" name={ranges.b.label} stroke="hsl(var(--lilac))" fill="url(#gB)" strokeWidth={2} strokeDasharray="4 4" />
              </AreaChart>
            </ResponsiveContainer>
            <p className="text-[11px] text-stone mt-2">Eixo X alinhado por posição real dentro de cada janela em horário de Brasília (0h = 1ª hora / d1 = 1º dia). Horas sem venda entram como zero, então "Hoje" para na hora atual e não se mistura com "Ontem".</p>
          </div>

          {/* Offer comparison */}
          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Ofertas</p>
              <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Receita por oferta — A vs B</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">Oferta</th>
                    <th className="py-2 font-bold text-right">A — receita</th>
                    <th className="py-2 font-bold text-right">B — receita</th>
                    <th className="py-2 font-bold text-right">Δ receita</th>
                    <th className="py-2 font-bold text-right">A — pedidos</th>
                    <th className="py-2 font-bold text-right">B — pedidos</th>
                    <th className="py-2 font-bold text-right">Δ pedidos</th>
                  </tr>
                </thead>
                <tbody>
                  {offerRows.map((r) => (
                    <tr key={r.key} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink">{offerLabel(r.key)}</td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(r.a.revenue)}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{brl(r.b.revenue)}</td>
                      <td className={cn("py-2.5 text-right font-mono font-bold", r.dRev >= 0 ? "text-cobalt-shadow" : "text-destructive")}>{signedPct(r.dRev)}</td>
                      <td className="py-2.5 text-right font-mono">{r.a.orders}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{r.b.orders}</td>
                      <td className={cn("py-2.5 text-right font-mono font-bold", r.dOrd >= 0 ? "text-cobalt-shadow" : "text-destructive")}>{signedPct(r.dOrd)}</td>
                    </tr>
                  ))}
                  {offerRows.length === 0 && (
                    <tr><td colSpan={7} className="py-6 text-center text-stone text-sm">Sem dados de oferta nos períodos.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* State comparison */}
          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Geografia</p>
              <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Top UFs — A vs B</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">UF</th>
                    <th className="py-2 font-bold text-right">A — receita</th>
                    <th className="py-2 font-bold text-right">A — pedidos</th>
                    <th className="py-2 font-bold text-right">B — receita</th>
                    <th className="py-2 font-bold text-right">B — pedidos</th>
                    <th className="py-2 font-bold text-right">Δ receita</th>
                  </tr>
                </thead>
                <tbody>
                  {stateRows.map((r) => (
                    <tr key={r.key} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink">{r.key}</td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(r.a.revenue)}</td>
                      <td className="py-2.5 text-right font-mono">{r.a.orders}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{brl(r.b.revenue)}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{r.b.orders}</td>
                      <td className={cn("py-2.5 text-right font-mono font-bold", r.dRev >= 0 ? "text-cobalt-shadow" : "text-destructive")}>{signedPct(r.dRev)}</td>
                    </tr>
                  ))}
                  {stateRows.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-stone text-sm">Sem vendas por UF nos períodos.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* UTM comparison */}
          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Aquisição</p>
              <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Fontes UTM — A vs B</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">Source</th>
                    <th className="py-2 font-bold text-right">A — receita</th>
                    <th className="py-2 font-bold text-right">A — pedidos</th>
                    <th className="py-2 font-bold text-right">B — receita</th>
                    <th className="py-2 font-bold text-right">B — pedidos</th>
                    <th className="py-2 font-bold text-right">Δ receita</th>
                  </tr>
                </thead>
                <tbody>
                  {utmRows.map((r) => (
                    <tr key={r.key} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink">{r.key}</td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(r.a.revenue)}</td>
                      <td className="py-2.5 text-right font-mono">{r.a.orders}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{brl(r.b.revenue)}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{r.b.orders}</td>
                      <td className={cn("py-2.5 text-right font-mono font-bold", r.dRev >= 0 ? "text-cobalt-shadow" : "text-destructive")}>{signedPct(r.dRev)}</td>
                    </tr>
                  ))}
                  {utmRows.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-stone text-sm">Sem fontes UTM nos períodos.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-[11px] text-stone text-center">
            {dataA.totalRowsScanned + dataB.totalRowsScanned} pedidos analisados ({dataA.totalRowsScanned} em A · {dataB.totalRowsScanned} em B) · BRT
          </p>
        </>
      )}

      {isFetching && !isLoading && (
        <div className="fixed bottom-4 right-4 bg-card border border-ink/10 rounded-full px-3 py-2 shadow-floating flex items-center gap-2 text-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-cobalt" /> Atualizando…
        </div>
      )}
    </div>
  );
};

export default CompareTab;
