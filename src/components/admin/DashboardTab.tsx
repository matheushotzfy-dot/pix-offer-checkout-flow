import { useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Loader2, TrendingUp, TrendingDown, RefreshCw, DollarSign, ShoppingCart, Receipt, QrCode, Percent, Clock, Zap, AlertTriangle } from "lucide-react";
import { useAdminMetrics, type MetricsFilters } from "@/hooks/useAdminMetrics";
import { brl, brlCompact, pct, signedPct, brtDateTime, brtDate, offerLabel } from "@/lib/admin/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { HourDowHeatmap } from "@/components/admin/charts/HourDowHeatmap";
import { PrintedKitsMetrics } from "@/components/admin/PrintedKitsMetrics";

type Period = "today" | "yesterday" | "7d" | "30d" | "90d" | "custom";

const brtDayStartUtcIso = (offsetDays: number) => {
  const now = new Date();
  const brt = new Date(now.getTime() - 3 * 3600_000);
  const startUtcMs = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() + offsetDays) + 3 * 3600_000;
  return new Date(startUtcMs).toISOString();
};

const periodRange = (p: Period, customFrom?: string, customTo?: string): { from: string; to: string } => {
  const now = new Date();
  const to = now.toISOString();
  if (p === "today") return { from: brtDayStartUtcIso(0), to };
  if (p === "yesterday") return { from: brtDayStartUtcIso(-1), to: brtDayStartUtcIso(0) };
  if (p === "custom") {
    const from = customFrom ? new Date(`${customFrom}T00:00:00-03:00`).toISOString() : brtDayStartUtcIso(-7);
    const toIso = customTo ? new Date(`${customTo}T23:59:59-03:00`).toISOString() : to;
    return { from, to: toIso };
  }
  const days = p === "7d" ? 7 : p === "30d" ? 30 : 90;
  return { from: new Date(now.getTime() - days * 86_400_000).toISOString(), to };
};

const COLORS = ["hsl(var(--cobalt))", "hsl(var(--aqua))", "hsl(var(--lilac))", "hsl(var(--ink))", "hsl(var(--stone))"];
const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

interface KpiCardProps { label: string; value: string; delta?: number; icon: React.ElementType; hint?: string }
const KpiCard = ({ label, value, delta, icon: Icon, hint }: KpiCardProps) => {
  const positive = (delta ?? 0) >= 0;
  return (
    <div className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone truncate">{label}</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1 truncate">{value}</p>
        </div>
        <div className="h-9 w-9 rounded-xl bg-cobalt-soft flex items-center justify-center shrink-0">
          <Icon className="h-4 w-4 text-cobalt-shadow" />
        </div>
      </div>
      {typeof delta === "number" ? (
        <div className={cn("mt-2 inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full",
          positive ? "bg-cobalt/10 text-cobalt-shadow" : "bg-destructive/10 text-destructive")}>
          {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {signedPct(delta)}
          <span className="text-stone font-normal ml-1">vs. período anterior</span>
        </div>
      ) : hint ? (
        <p className="text-[11px] text-stone mt-2">{hint}</p>
      ) : null}
    </div>
  );
};

const ChartCard = ({ title, subtitle, children, className }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) => (
  <div className={cn("bg-card border border-ink/10 rounded-3xl p-5 shadow-paper", className)}>
    <div className="mb-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">{subtitle || "Analytics"}</p>
      <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">{title}</h3>
    </div>
    {children}
  </div>
);

const DashboardTab = () => {
  const [period, setPeriod] = useState<Period>("30d");
  // Datas padrão do seletor sempre no dia-calendário de Brasília (UTC-3).
  const brtDayInput = (msOffset = 0) =>
    new Date(Date.now() + msOffset - 3 * 3600_000).toISOString().slice(0, 10);
  const [customFrom, setCustomFrom] = useState<string>(() => brtDayInput(-7 * 86_400_000));
  const [customTo, setCustomTo] = useState<string>(() => brtDayInput());

  const [offer, setOffer] = useState<string>("all");
  const [utmSource, setUtmSource] = useState<string>("all");
  const [stateFilter, setStateFilter] = useState<string>("all");

  const filters: MetricsFilters = useMemo(() => ({
    ...periodRange(period, customFrom, customTo),
    offer: offer === "all" ? null : offer,
    utmSource: utmSource === "all" ? null : utmSource,
    state: stateFilter === "all" ? null : stateFilter,
  }), [period, customFrom, customTo, offer, utmSource, stateFilter]);

  const { data, isLoading, isFetching, refetch, error } = useAdminMetrics(filters, true);

  if (error) {
    return (
      <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-2xl p-4">
        Erro ao carregar métricas: {(error as Error).message}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-card border border-ink/10 rounded-3xl p-4 shadow-paper sticky top-2 z-10 backdrop-blur">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Período</p>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Hoje</SelectItem>
                <SelectItem value="yesterday">Ontem</SelectItem>
                <SelectItem value="7d">Últimos 7 dias</SelectItem>
                <SelectItem value="30d">Últimos 30 dias</SelectItem>
                <SelectItem value="90d">Últimos 90 dias</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Oferta</p>
            <Select value={offer} onValueChange={setOffer}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="single">1 un.</SelectItem>
                <SelectItem value="duo">2 un.</SelectItem>
                <SelectItem value="trio">3 un.</SelectItem>
                <SelectItem value="mega">5 un.</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Fonte UTM</p>
            <Select value={utmSource} onValueChange={setUtmSource}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {data?.utmSources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Estado (UF)</p>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {data?.states.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <button
            onClick={() => refetch()}
            className="h-10 mt-auto rounded-xl bg-ink text-background font-sans font-bold text-sm flex items-center justify-center gap-2 hover:bg-ink/90 transition"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            Atualizar
          </button>
        </div>
        {period === "custom" && (
          <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">De</p>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="h-10 w-full rounded-md border border-ink/15 bg-card px-3 text-sm" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Até</p>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="h-10 w-full rounded-md border border-ink/15 bg-card px-3 text-sm" />
            </div>
          </div>
        )}
      </div>

      {isLoading || !data ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Receita paga" value={brl(data.kpis.revenue?.value ?? 0)} delta={data.kpis.revenue?.delta ?? 0} icon={DollarSign} />
            <KpiCard label="Pedidos pagos" value={String(data.kpis.orders?.value ?? 0)} delta={data.kpis.orders?.delta ?? 0} icon={ShoppingCart} />
            <KpiCard label="Ticket médio" value={brl(data.kpis.ticket?.value ?? 0)} delta={data.kpis.ticket?.delta ?? 0} icon={Receipt} />
            <KpiCard label="PIX gerados" value={String(data.kpis.pixGenerated?.value ?? 0)} delta={data.kpis.pixGenerated?.delta ?? 0} icon={QrCode} />
            <KpiCard label="Conversão PIX→Pago" value={pct(data.kpis.conv?.value ?? 0)} delta={data.kpis.conv?.delta ?? 0} icon={Percent} />
            <KpiCard label="Receita hoje (BRT)" value={brl(data.kpis.revenueToday?.value ?? 0)} icon={Clock} hint="Desde 00:00 de Brasília" />
            <KpiCard label="Vendas hoje (BRT)" value={String(data.kpis.ordersToday?.value ?? 0)} icon={Zap} hint="Pagos desde 00:00 de Brasília" />
            <KpiCard label="Reembolsos/falhas" value={String(data.kpis.refunds?.value ?? 0)} delta={data.kpis.refunds?.delta ?? 0} icon={AlertTriangle} />
          </div>

          {data.printedKits && <PrintedKitsMetrics kits={data.printedKits} />}

          {/* Order bump: item extra */}
          {data.upsell && data.upsell.ordersWith > 0 && (
            <ChartCard title="Item extra · histórico" subtitle="Oferta antiga, desativada">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Adesão (pedidos)</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.upsell.takeRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.upsell.ordersWith} com · {data.upsell.ordersWithout} sem</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Cliques na oferta</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.upsell.clickRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.upsell.adds} adições / {data.upsell.impressions} views</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket médio</p>
                  <p className={cn("font-display text-2xl mt-1", data.upsell.ticketLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.upsell.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.upsell.ticketWith)} vs. {brl(data.upsell.ticketWithout)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita incremental</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.upsell.incrementalRevenue)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.upsell.paidWith} pagos com item extra</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX→Pago (com oferta)</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.upsell.convWith)}</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX→Pago (sem oferta)</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.upsell.convWithout)}</p>
                </div>
              </div>
            </ChartCard>
          )}

          {/* Oferta relâmpago: Kit Ritual por R$ 19,99 (modal ao gerar o PIX) */}
          {data.kitFlash && (
            <ChartCard title="Relâmpago · 3 guarda-chuvas estampados · R$ 19,99" subtitle="Trio não adicionado no checkout · inclui histórico do mesmo espaço de oferta">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Adesão (pedidos)</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.kitFlash.takeRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitFlash.ordersWith} com · {data.kitFlash.ordersWithout} sem</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Aceite no modal</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.kitFlash.clickRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitFlash.adds} aceitaram · {data.kitFlash.declines} recusaram / {data.kitFlash.impressions} views</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket médio</p>
                  <p className={cn("font-display text-2xl mt-1", data.kitFlash.ticketLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.kitFlash.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.kitFlash.ticketWith)} vs. {brl(data.kitFlash.ticketWithout)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita incremental</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.kitFlash.incrementalRevenue)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitFlash.paidWith} pagos com o kit relâmpago</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-destructive/10 border border-destructive/25 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Abandono no modal</p>
                  <p className={cn("font-display text-xl mt-1", (data.kitFlash.abandonRate ?? 0) > 0.15 ? "text-destructive" : "text-ink")}>
                    {pct(data.kitFlash.abandonRate ?? 0)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">
                    {data.kitFlash.abandons ?? 0} saíram sem escolher · {pct(data.kitFlash.decisionRate ?? 0)} decidiram
                  </p>
                </div>
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX→Pago (com kit)</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.kitFlash.convWith)}</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX→Pago (sem kit)</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.kitFlash.convWithout)}</p>
                </div>
              </div>
              <p className="text-[11px] text-stone mt-3">
                Leitura rápida: abandono no modal = clientes que preencheram tudo, viram a oferta e saíram sem clicar em nada. Acima de ~15% já vale simplificar. Se a conversão com kit ficar próxima da sem e o ticket subir, a oferta compensa.
              </p>
            </ChartCard>
          )}

          {/* Oferta Dois: Spray Firminha R$ 19,99 (modal ao gerar o PIX, para quem levou o kit) */}
          {data.sprayOffer && data.sprayOffer.orders > 0 && (
            <ChartCard title="Spray · histórico" subtitle="Oferta antiga, desativada">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Aceite no modal</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.sprayOffer.clickRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.sprayOffer.adds} aceitaram · {data.sprayOffer.declines} recusaram / {data.sprayOffer.impressions} views</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Sprays pagos</p>
                  <p className="font-display text-2xl text-ink mt-1">{data.sprayOffer.paid}</p>
                  <p className="text-[11px] text-stone mt-1">de {data.sprayOffer.orders} pedidos com spray</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita incremental</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.sprayOffer.revenue)}</p>
                  <p className="text-[11px] text-stone mt-1">lucro estimado {brl(data.sprayOffer.profit)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX→Pago</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.sprayOffer.conv)}</p>
                  <p className="text-[11px] text-stone mt-1">{pct(data.sprayOffer.abandonRate)} saíram sem escolher</p>
                </div>
              </div>
            </ChartCard>
          )}


          {/* Order bump do Kit Ritual Completo R$ 29,99 na tela de dados */}
          {data.kitBump && (
            <ChartCard
              title="Checkout · 3 guarda-chuvas estampados · R$ 39,99"
              subtitle="Trio estampado · inclui histórico do mesmo espaço de oferta"
            >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Compraram o kit</p>
                  <p className="font-display text-2xl text-ink mt-1">{data.kitBump.paidWith}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.ordersWith} pedidos com kit · {pct(data.kitBump.takeRate)} de adesão</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Aceite na tela</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.kitBump.clickRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.adds} marcaram · {data.kitBump.removes} desmarcaram / {data.kitBump.seen} viram</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita incremental</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.kitBump.incrementalRevenue)}</p>
                  <p className="text-[11px] text-stone mt-1">lucro estimado {brl(data.kitBump.profit)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket médio</p>
                  <p className={cn("font-display text-2xl mt-1", data.kitBump.ticketLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.kitBump.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.kitBump.ticketWith)} vs. {brl(data.kitBump.ticketWithout)}</p>
                </div>
              </div>

              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone mt-4">Saída da tela de dados</p>
              <div className="mt-1 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Abriram os dados</p>
                  <p className="font-display text-xl text-ink mt-1">{data.kitBump.dataSessions}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.seen} chegaram a ver o kit</p>
                </div>
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Seguiram para o PIX</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.kitBump.formSubmitRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.submits} de {data.kitBump.dataSessions} sessões</p>
                </div>
                <div className="rounded-2xl bg-destructive/10 border border-destructive/25 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Saíram sem gerar PIX</p>
                  <p className={cn("font-display text-xl mt-1", data.kitBump.abandonRate > 0.5 ? "text-destructive" : "text-ink")}>
                    {pct(data.kitBump.abandonRate)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.abandons} abandonaram o formulário</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Com kit vs. sem kit</p>
                  <p className={cn("font-display text-xl mt-1", data.kitBump.submitRateLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.kitBump.submitRateLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">
                    {pct(data.kitBump.submitRateWithKit)} ({data.kitBump.sessionsWithKit}) vs. {pct(data.kitBump.submitRateWithoutKit)} ({data.kitBump.sessionsWithoutKit}) chegam ao PIX
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão com kit</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.kitBump.convWith)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.paidWith} pagos de {data.kitBump.ordersWith}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão sem kit</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.kitBump.convWithout)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.kitBump.paidWithout} pagos de {data.kitBump.ordersWithout}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Trio checkout × Trio relâmpago</p>
                  <p className="font-display text-xl text-ink mt-1">
                    {data.kitBump.paidWith} × {data.kitFlash?.paidWith ?? 0}
                  </p>
                  <p className="text-[11px] text-stone mt-1">
                    receita {brl(data.kitBump.incrementalRevenue)} × {brl(data.kitFlash?.incrementalRevenue ?? 0)}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-stone mt-3">
                Leitura rápida: "seguiram para o PIX" mostra quem abriu a tela de dados e chegou a gerar o pagamento. Se a taxa de quem levou o kit ficar igual ou acima da de quem não levou, o bloco não está atrapalhando o preenchimento; se ficar bem abaixo, ele está tirando gente do formulário.
              </p>
            </ChartCard>
          )}

          {/* Oferta pós-pagamento: Spray Firminha R$ 19,99 (depois do PIX pago) */}
          {data.postsell && data.postsell.orders > 0 && (
            <ChartCard title="Pós-PIX · histórico" subtitle="Oferta antiga, desativada">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Adesão (pedidos)</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.postsell.takeRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.postsell.orders} sprays gerados / {data.postsell.eligible} pagos elegíveis</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Aceite na tela</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.postsell.clickRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.postsell.adds} aceitaram · {data.postsell.declines} recusaram / {data.postsell.impressions} views</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita incremental</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.postsell.revenue)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.postsell.paid} sprays pagos · lucro {brl(data.postsell.profit)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ganho no faturamento</p>
                  <p className={cn("font-display text-2xl mt-1", data.postsell.ticketLift > 0 ? "text-cobalt-shadow" : "text-ink")}>
                    {signedPct(data.postsell.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">receita do spray sobre a receita paga base</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-destructive/10 border border-destructive/25 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Abandono na tela</p>
                  <p className={cn("font-display text-xl mt-1", data.postsell.abandonRate > 0.4 ? "text-destructive" : "text-ink")}>
                    {pct(data.postsell.abandonRate)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{data.postsell.abandons} saíram sem escolher · {pct(data.postsell.decisionRate)} decidiram</p>
                </div>
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão PIX do spray</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.postsell.conv)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.postsell.paid} de {data.postsell.orders} sprays pagos</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket do spray</p>
                  <p className="font-display text-xl text-ink mt-1">{brl(data.postsell.paid > 0 ? data.postsell.revenue / data.postsell.paid : 0)}</p>
                </div>
              </div>
              <p className="text-[11px] text-stone mt-3">
                Leitura rápida: como o cliente já pagou, o abandono aqui não custa venda nenhuma — tudo que entra é receita 100% incremental. Se o aceite ficar acima de ~8% e a conversão do PIX do spray acima de ~40%, a oferta está saudável.
              </p>
            </ChartCard>
          )}




          {/* Kit completo 4 em 1: impacto em ticket e lucro líquido */}
          {data.mega && (
            <ChartCard title="5 guarda-chuvas Vivenpro · R$ 49,99" subtitle="Impacto em ticket e lucro líquido (bruto − 5% − R$ 1,69)">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Adesão (pedidos)</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.mega.shareOrders)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.mega.orders} pedidos · {data.mega.paid} pagos</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket vs. outros kits</p>
                  <p className={cn("font-display text-2xl mt-1", data.mega.ticketLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.mega.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.mega.ticket)} vs. {brl(data.mega.ticketOthers)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Lucro por venda</p>
                  <p className={cn("font-display text-2xl mt-1", data.mega.profitLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.mega.profitLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.mega.profitPerOrder)} vs. {brl(data.mega.profitPerOrderOthers)}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Lucro do kit de 5</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.mega.profit)}</p>
                  <p className="text-[11px] text-stone mt-1">{pct(data.mega.shareProfit)} do lucro total ({brl(data.mega.totalProfit)})</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Conversão kit de 5</p>
                  <p className="font-display text-xl text-ink mt-1">{pct(data.mega.conv)}</p>
                  <p className="text-[11px] text-stone mt-1">outros kits: {pct(data.mega.convOthers)}</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Ticket geral · antes/depois</p>
                  <p className={cn("font-display text-xl mt-1", data.mega.beforeAfter.ticketLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.mega.beforeAfter.ticketLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.mega.before.ticket)} → {brl(data.mega.after.ticket)}</p>
                </div>
                <div className="rounded-2xl bg-honey-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Lucro/venda · antes/depois</p>
                  <p className={cn("font-display text-xl mt-1", data.mega.beforeAfter.profitPerOrderLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.mega.beforeAfter.profitPerOrderLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">{brl(data.mega.before.profitPerOrder)} → {brl(data.mega.after.profitPerOrder)}</p>
                </div>
                <div className="rounded-2xl bg-cobalt-soft/40 border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Lucro total · antes/depois</p>
                  <p className={cn("font-display text-xl mt-1", data.mega.beforeAfter.profitLift >= 0 ? "text-cobalt-shadow" : "text-destructive")}>
                    {signedPct(data.mega.beforeAfter.profitLift)}
                  </p>
                  <p className="text-[11px] text-stone mt-1">
                    {brlCompact(data.mega.before.profit)} → {brlCompact(data.mega.after.profit)}
                    {data.mega.windowDays > 0 ? ` · janelas de ${data.mega.windowDays}d` : ""}
                  </p>
                </div>
              </div>
              {data.mega.launchedAt && (
                <p className="text-[11px] text-stone mt-3">
                  Lançamento do kit de 5: {brtDateTime(data.mega.launchedAt)} · comparação usa janelas simétricas antes/depois.
                </p>
              )}
            </ChartCard>
          )}


          {/* Frete escolhido no checkout */}
          {data.shipping && (
            <ChartCard title="Frete escolhido" subtitle="PAC R$ 3,99 vs. SEDEX R$ 12,90 (BRT)">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">SEDEX (frete mais caro)</p>
                  <p className="font-display text-2xl text-ink mt-1">{data.shipping.sedex.orders}</p>
                  <p className="text-[11px] text-stone mt-1">{pct(data.shipping.sedexRate)} dos pedidos · {data.shipping.sedex.paid} pagos</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">PAC</p>
                  <p className="font-display text-2xl text-ink mt-1">{data.shipping.pac.orders}</p>
                  <p className="text-[11px] text-stone mt-1">{data.shipping.pac.paid} pagos</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">SEDEX entre os pagos</p>
                  <p className="font-display text-2xl text-ink mt-1">{pct(data.shipping.sedexPaidRate)}</p>
                  <p className="text-[11px] text-stone mt-1">{data.shipping.sedex.paid} de {data.shipping.totalPaid} pagos</p>
                </div>
                <div className="rounded-2xl border border-ink/10 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Receita de frete SEDEX</p>
                  <p className="font-display text-2xl text-ink mt-1">{brl(data.shipping.sedexRevenueExtra)}</p>
                  <p className="text-[11px] text-stone mt-1">R$ 12,90 × pedidos pagos</p>
                </div>
              </div>
              {data.shipping.free.orders > 0 && (
                <p className="text-[11px] text-stone mt-3">Frete grátis: {data.shipping.free.orders} pedidos ({data.shipping.free.paid} pagos)</p>
              )}
            </ChartCard>
          )}





          {/* Timeseries */}
          <ChartCard title="Receita e pedidos ao longo do tempo" subtitle={data.useHourly ? "Por hora" : "Por dia"}>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.timeseries}>
                <defs>
                  <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--cobalt))" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="hsl(var(--cobalt))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--ink) / 0.08)" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "hsl(var(--stone))" }} tickFormatter={(v: string) => data.useHourly ? v.slice(11, 16) : brtDate(v)} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--stone))" }} tickFormatter={(v: number) => brlCompact(v)} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }}
                  formatter={(v: number, name: string) => name === "revenue" ? [brl(v), "Receita"] : [v, name === "orders" ? "Pedidos" : "PIX"]}
                  labelFormatter={(l: string) => data.useHourly ? l.replace("T", " ") : brtDate(l)}
                />
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--cobalt))" fill="url(#gRev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <div className="grid md:grid-cols-2 gap-4">
            {/* By state */}
            <ChartCard title="Receita por UF" subtitle="Top 15 estados">
              <ResponsiveContainer width="100%" height={340}>
                <BarChart data={data.byState.slice(0, 15)} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--ink) / 0.08)" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(var(--stone))" }} tickFormatter={(v: number) => brlCompact(v)} />
                  <YAxis type="category" dataKey="key" tick={{ fontSize: 11, fill: "hsl(var(--ink))" }} width={40} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }}
                    formatter={(v: number) => brl(v)}
                  />
                  <Bar dataKey="revenue" fill="hsl(var(--cobalt))" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            {/* By city */}
            <ChartCard title="Top cidades" subtitle="Receita">
              <ResponsiveContainer width="100%" height={340}>
                <BarChart data={data.byCity.slice(0, 10)} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--ink) / 0.08)" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(var(--stone))" }} tickFormatter={(v: number) => brlCompact(v)} />
                  <YAxis type="category" dataKey="key" tick={{ fontSize: 10, fill: "hsl(var(--ink))" }} width={120} tickFormatter={(k: string) => k.split("|")[0]} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }}
                    formatter={(v: number) => brl(v)}
                    labelFormatter={(k: string) => { const [c, s] = k.split("|"); return `${c} · ${s}`; }}
                  />
                  <Bar dataKey="revenue" fill="hsl(var(--lilac))" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            {/* Offer mix */}
            <ChartCard title="Mix de ofertas" subtitle="Por receita">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={data.byOffer.map((o) => ({ ...o, name: offerLabel(o.key) }))} dataKey="revenue" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95} paddingAngle={2}>
                    {data.byOffer.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => brl(v)} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            {/* Device mix */}
            <ChartCard title="Dispositivos" subtitle="Onde compram">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={data.byDevice.map((d) => ({ ...d, name: d.key }))} dataKey="orders" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95} paddingAngle={2}>
                    {data.byDevice.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number, _n, p) => [`${v} pedidos · ${brl((p.payload as { revenue: number }).revenue)}`, p.payload.name]} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--ink) / 0.15)", borderRadius: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Heatmap hour x day */}
          <ChartCard title="Melhor horário de venda" subtitle="Hora × Dia da semana (BRT) — clicável">
            <HourDowHeatmap data={data.hourDow} />
          </ChartCard>


          {/* Funnel per offer */}
          <ChartCard title="Funil por oferta" subtitle="PIX gerado → Pago">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">Oferta</th>
                    <th className="py-2 font-bold text-right">PIX</th>
                    <th className="py-2 font-bold text-right">Pagos</th>
                    <th className="py-2 font-bold text-right">Conversão</th>
                    <th className="py-2 font-bold text-right">Receita</th>
                  </tr>
                </thead>
                <tbody>
                  {data.funnel.map((f) => (
                    <tr key={f.offer} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink">{offerLabel(f.offer)}</td>
                      <td className="py-2.5 text-right text-stone font-mono">{f.pix}</td>
                      <td className="py-2.5 text-right text-ink font-mono font-bold">{f.paid}</td>
                      <td className="py-2.5 text-right">
                        <span className="inline-block bg-cobalt/10 text-cobalt-shadow font-bold text-xs px-2 py-0.5 rounded-full">{pct(f.conv)}</span>
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(f.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>

          {/* UTM ranking */}
          <ChartCard title="Ranking de campanhas (UTM)" subtitle="Top 20 fontes">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">Source</th>
                    <th className="py-2 font-bold">Medium</th>
                    <th className="py-2 font-bold">Campanha</th>
                    <th className="py-2 font-bold text-right">Pedidos</th>
                    <th className="py-2 font-bold text-right">Receita</th>
                    <th className="py-2 font-bold text-right">Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {data.utmRanking.map((u) => (
                    <tr key={u.key} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink">{u.source}</td>
                      <td className="py-2.5 text-stone font-mono text-xs">{u.medium}</td>
                      <td className="py-2.5 text-stone font-mono text-xs truncate max-w-[220px]">{u.campaign}</td>
                      <td className="py-2.5 text-right font-mono">{u.orders}</td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(u.revenue)}</td>
                      <td className="py-2.5 text-right font-mono text-stone">{brl(u.revenue / Math.max(u.orders, 1))}</td>
                    </tr>
                  ))}
                  {data.utmRanking.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-stone text-sm">Sem dados de UTM no período.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </ChartCard>

          {/* Recent orders */}
          <ChartCard title="Últimos pedidos pagos" subtitle="Top 25 mais recentes">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-stone border-b border-ink/10">
                    <th className="py-2 font-bold">Cliente</th>
                    <th className="py-2 font-bold">Local</th>
                    <th className="py-2 font-bold">Oferta</th>
                    <th className="py-2 font-bold">Canal</th>
                    <th className="py-2 font-bold text-right">Valor</th>
                    <th className="py-2 font-bold text-right">Quando</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentOrders.map((o) => (
                    <tr key={o.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 font-bold text-ink truncate max-w-[180px]">{o.name}</td>
                      <td className="py-2.5 text-stone text-xs">{o.city}/{o.state}</td>
                      <td className="py-2.5 text-xs">{offerLabel(o.offer)}</td>
                      <td className="py-2.5 text-xs font-mono text-stone truncate max-w-[160px]">{o.utm_source || "(direto)"}</td>
                      <td className="py-2.5 text-right font-mono font-bold text-ink">{brl(o.amount_cents)}</td>
                      <td className="py-2.5 text-right text-xs font-mono text-stone">{brtDateTime(o.at)}</td>
                    </tr>
                  ))}
                  {data.recentOrders.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-stone text-sm">Sem pedidos pagos no período.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </ChartCard>

          <p className="text-[11px] text-stone text-center">
            {data.totalRowsScanned} pedidos analisados · dados em tempo real via Lovable Cloud
          </p>
        </>
      )}

      {isFetching && !isLoading && (
        <div className="fixed bottom-4 right-4 bg-card border border-ink/10 rounded-full px-3 py-2 shadow-floating flex items-center gap-2 text-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-cobalt" />
          Atualizando…
        </div>
      )}
    </div>
  );
};

export default DashboardTab;
