import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Loader2, RefreshCw, Filter, TrendingDown, Clock, Smartphone, Globe, Package, MousePointerClick } from "lucide-react";

/* ------------------------------------------------------------------ tipos */

interface StepRow { step: string; ord: number; sessions: number }
interface SegRow {
  dim: string; key: string; sessions: number; checkouts: number;
  submits: number; pix: number; paid: number; revenue: number;
}
interface TsRow { day: string; sessions: number; checkouts: number; submits: number; paid: number; revenue: number }
interface HourRow { hour: number; sessions: number; paid: number; revenue: number }
interface Report {
  totals: { sessions: number; paid: number; revenue: number; orders: number };
  steps: StepRow[];
  dropoff: StepRow[];
  segments: SegRow[];
  timeseries: TsRow[];
  hours: HourRow[];
  timing: { median_to_submit: number; median_form: number; median_session: number; avg_scroll: number };
}
interface Marker { id: string; changed_at: string; label: string; notes: string | null }
interface FunnelResponse {
  window: { from: string; to: string };
  compareWindow: { from: string; to: string };
  current: Report;
  previous: Report;
  markers: Marker[];
}

/* ---------------------------------------------------------------- helpers */

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const pp = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)} p.p.`;
const num = (v: number) => v.toLocaleString("pt-BR");
const rate = (a: number, b: number) => (b > 0 ? a / b : 0);
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);
const fmtDate = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

const STEP_LABEL: Record<string, string> = {
  site_view: "Entrou no site",
  offer_view: "Viu os combos",
  offer_select: "Escolheu um combo",
  checkout_view: "Abriu a tela de dados",
  checkout_start: "Começou a preencher",
  address_ok: "Endereço confirmado",
  checkout_submit: "Enviou o formulário",
  pix_view: "Viu o PIX",
  pix_copy: "Copiou o código PIX",
  paid: "Pagou",
};

const DIM_LABEL: Record<string, { title: string; icon: typeof Smartphone }> = {
  device: { title: "Por aparelho", icon: Smartphone },
  utm: { title: "Por origem da campanha", icon: Globe },
  offer: { title: "Por combo escolhido", icon: Package },
  browser: { title: "Por navegador", icon: MousePointerClick },
};

const stepMap = (rows: StepRow[]) => {
  const m = new Map<string, number>();
  for (const r of rows ?? []) m.set(r.step, Number(r.sessions) || 0);
  return m;
};

const PRESETS = [
  { key: "24h", label: "24 horas", hours: 24 },
  { key: "48h", label: "48 horas", hours: 48 },
  { key: "7d", label: "7 dias", hours: 24 * 7 },
  { key: "14d", label: "14 dias", hours: 24 * 14 },
  { key: "30d", label: "30 dias", hours: 24 * 30 },
] as const;

/* ------------------------------------------------------------- subcomponentes */

const Card = ({ title, icon: Icon, children }: { title: string; icon?: typeof Smartphone; children: React.ReactNode }) => (
  <section className="admin-data-section bg-card border-2 border-ink/10 rounded-3xl p-5 shadow-paper">
    <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-foreground mb-4">
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {title}
    </h3>
    {children}
  </section>
);

const Delta = ({ value, higherIsBetter = true, unit = "pp" }: { value: number; higherIsBetter?: boolean; unit?: "pp" | "pct" }) => {
  const good = higherIsBetter ? value >= 0 : value <= 0;
  const text = unit === "pp" ? pp(value) : `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
  return (
    <span className={cn("rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums", good ? "bg-aqua/15 text-aqua" : "bg-destructive/10 text-destructive")}>
      {text}
    </span>
  );
};

/* ------------------------------------------------------------------- tab */

export const FunilTab = () => {
  const [preset, setPreset] = useState<(typeof PRESETS)[number]["key"]>("48h");
  const [markerId, setMarkerId] = useState<string>("auto");
  const [data, setData] = useState<FunnelResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const hours = PRESETS.find((p) => p.key === preset)!.hours;
      const now = new Date();
      let from = new Date(now.getTime() - hours * 3600_000).toISOString();
      let to = now.toISOString();
      let compareFrom: string | null = null;
      let compareTo: string | null = null;

      // Quando o admin escolhe uma mudança (ex.: troca de preço), comparamos
      // exatamente o mesmo tempo antes e depois daquele instante.
      const marker = data?.markers.find((m) => m.id === markerId);
      if (marker) {
        const changed = new Date(marker.changed_at).getTime();
        const span = Math.min(hours * 3600_000, now.getTime() - changed);
        from = new Date(changed).toISOString();
        to = new Date(changed + span).toISOString();
        compareTo = new Date(changed).toISOString();
        compareFrom = new Date(changed - span).toISOString();
      }

      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;
      const { data: res, error: err } = await supabase.functions.invoke("admin-funnel", {
        body: { from, to, compareFrom, compareTo },
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
      if (err) throw err;
      if ((res as { error?: string })?.error) throw new Error((res as { error?: string }).error);
      setData(res as FunnelResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar o funil");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, markerId]);

  useEffect(() => { void load(); }, [load]);

  const cur = data?.current;
  const prev = data?.previous;

  const funnel = useMemo(() => {
    if (!cur) return [];
    const c = stepMap(cur.steps);
    const p = stepMap(prev?.steps ?? []);
    const order = Object.keys(STEP_LABEL);
    const top = c.get("site_view") || 0;
    const topPrev = p.get("site_view") || 0;
    return order.map((step, i) => {
      const value = c.get(step) || 0;
      const before = p.get(step) || 0;
      const prevStep = i === 0 ? null : order[i - 1];
      const prevValue = prevStep ? c.get(prevStep) || 0 : value;
      const prevValueBefore = prevStep ? p.get(prevStep) || 0 : before;
      return {
        step,
        label: STEP_LABEL[step],
        value,
        before,
        share: rate(value, top),
        shareBefore: rate(before, topPrev),
        stepRate: rate(value, prevValue),
        stepRateBefore: rate(before, prevValueBefore),
        lost: Math.max(prevValue - value, 0),
      };
    });
  }, [cur, prev]);

  const segs = useMemo(() => {
    const by: Record<string, SegRow[]> = {};
    for (const s of cur?.segments ?? []) {
      (by[s.dim] ||= []).push(s);
    }
    for (const k of Object.keys(by)) {
      by[k].sort((a, b) => Number(b.sessions) - Number(a.sessions));
      by[k] = by[k].slice(0, 8);
    }
    return by;
  }, [cur]);

  const prevSegKey = useMemo(() => {
    const m = new Map<string, SegRow>();
    for (const s of prev?.segments ?? []) m.set(`${s.dim}|${s.key}`, s);
    return m;
  }, [prev]);

  const totalsConv = rate(Number(cur?.totals.paid ?? 0), Number(cur?.totals.sessions ?? 0));
  const totalsConvPrev = rate(Number(prev?.totals.paid ?? 0), Number(prev?.totals.sessions ?? 0));
  const rps = rate(Number(cur?.totals.revenue ?? 0), Number(cur?.totals.sessions ?? 0));
  const rpsPrev = rate(Number(prev?.totals.revenue ?? 0), Number(prev?.totals.sessions ?? 0));

  const worstDrop = useMemo(() => {
    const withPrev = funnel.filter((f, i) => i > 0);
    if (!withPrev.length) return null;
    return withPrev.reduce((a, b) => (b.lost > a.lost ? b : a));
  }, [funnel]);

  return (
    <div className="space-y-6">
      {/* ---- Controles ---- */}
      <div className="bg-card border-2 border-ink/10 rounded-3xl p-5 shadow-paper space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          {PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPreset(p.key)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition-colors",
                preset === p.key ? "bg-cobalt text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70",
              )}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => void load()}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-muted px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted/70"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Atualizar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-muted-foreground">Comparar com:</span>
          <button
            onClick={() => setMarkerId("auto")}
            className={cn(
              "rounded-xl px-3 py-1.5 text-xs font-bold transition-colors",
              markerId === "auto" ? "bg-ink text-background" : "bg-muted text-muted-foreground hover:bg-muted/70",
            )}
          >
            Período anterior
          </button>
          {(data?.markers ?? []).slice(0, 6).map((m) => (
            <button
              key={m.id}
              onClick={() => setMarkerId(m.id)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition-colors",
                markerId === m.id ? "bg-ink text-background" : "bg-muted text-muted-foreground hover:bg-muted/70",
              )}
              title={fmtDate(m.changed_at)}
            >
              Mudança: {m.label}
            </button>
          ))}
        </div>

        {data ? (
          <p className="text-[11px] text-muted-foreground">
            Depois: {fmtDate(data.window.from)} → {fmtDate(data.window.to)} · Antes: {fmtDate(data.compareWindow.from)} → {fmtDate(data.compareWindow.to)}
          </p>
        ) : null}
        {error ? <p className="text-xs font-bold text-destructive">{error}</p> : null}
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : null}

      {cur ? (
        <>
          {/* ---- Resumo ---- */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Visitantes (sessões)", value: num(Number(cur.totals.sessions)), delta: rate(Number(cur.totals.sessions) - Number(prev?.totals.sessions ?? 0), Number(prev?.totals.sessions ?? 1)), unit: "pct" as const },
              { label: "Compras pagas", value: num(Number(cur.totals.paid)), delta: rate(Number(cur.totals.paid) - Number(prev?.totals.paid ?? 0), Number(prev?.totals.paid ?? 1)), unit: "pct" as const },
              { label: "Conversão do site", value: pct(totalsConv), delta: totalsConv - totalsConvPrev, unit: "pp" as const },
              { label: "Receita por visitante", value: brl(rps), delta: rate(rps - rpsPrev, rpsPrev || 1), unit: "pct" as const },
            ].map((k) => (
              <div key={k.label} className="bg-card border-2 border-ink/10 rounded-3xl p-4 shadow-paper">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{k.label}</p>
                <p className="text-2xl font-black text-foreground tabular-nums mt-1">{k.value}</p>
                <div className="mt-2"><Delta value={k.delta} unit={k.unit} /></div>
              </div>
            ))}
          </div>

          {/* ---- Escada do funil ---- */}
          <Card title="Funil completo · degrau a degrau" icon={TrendingDown}>
            <div className="admin-wide-data grid grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr_0.8fr] gap-2 pb-2 border-b border-ink/10 text-[10px] font-black uppercase tracking-wide text-muted-foreground">
              <span>Etapa</span><span>Antes</span><span>Depois</span><span>% do degrau</span><span>Variação</span>
            </div>
            {funnel.map((f, i) => (
              <div key={f.step} className="admin-wide-data grid grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr_0.8fr] items-center gap-2 py-2.5 border-b border-ink/5 last:border-0">
                <div>
                  <p className="text-xs font-bold text-foreground">{f.label}</p>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full bg-cobalt" style={{ width: `${Math.max(f.share * 100, 1)}%` }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {pct(f.share)} de quem entrou{i > 0 ? ` · perdeu ${num(f.lost)}` : ""}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">{num(f.before)}</span>
                <span className="text-sm font-black text-foreground tabular-nums">{num(f.value)}</span>
                <span className="text-xs font-bold text-foreground tabular-nums">{i === 0 ? "—" : pct(f.stepRate)}</span>
                {i === 0 ? <span className="text-xs text-muted-foreground">—</span> : <Delta value={f.stepRate - f.stepRateBefore} />}
              </div>
            ))}
            {worstDrop ? (
              <p className="mt-4 rounded-2xl bg-destructive/5 px-4 py-3 text-xs font-bold text-destructive">
                Maior perda agora: {worstDrop.label.toLowerCase()} — {num(worstDrop.lost)} {worstDrop.lost === 1 ? "pessoa ficou" : "pessoas ficaram"} pelo caminho neste degrau.
              </p>
            ) : null}
          </Card>

          {/* ---- Onde as pessoas param ---- */}
          <Card title="Última etapa alcançada (onde a pessoa desistiu)">
            <div className="space-y-2">
              {(cur.dropoff ?? []).slice().sort((a, b) => Number(b.sessions) - Number(a.sessions)).map((d) => {
                const share = rate(Number(d.sessions), Number(cur.totals.sessions));
                return (
                  <div key={d.step} className="flex items-center gap-3">
                    <span className="w-44 shrink-0 text-xs font-bold text-foreground">{STEP_LABEL[d.step] ?? d.step}</span>
                    <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                      <div className={cn("h-full rounded-full", d.step === "paid" ? "bg-aqua" : "bg-destructive/60")} style={{ width: `${Math.max(share * 100, 1)}%` }} />
                    </div>
                    <span className="w-28 shrink-0 text-right text-xs font-black text-foreground tabular-nums">
                      {num(Number(d.sessions))} · {pct(share)}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* ---- Tempos e engajamento ---- */}
          <Card title="Tempo e engajamento" icon={Clock}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Da entrada ao envio dos dados", now: cur.timing.median_to_submit, was: prev?.timing.median_to_submit ?? 0, fmt: dur },
                { label: "Tempo preenchendo o formulário", now: cur.timing.median_form, was: prev?.timing.median_form ?? 0, fmt: dur },
                { label: "Duração da visita (mediana)", now: cur.timing.median_session, was: prev?.timing.median_session ?? 0, fmt: dur },
                { label: "Rolagem média da página", now: cur.timing.avg_scroll, was: prev?.timing.avg_scroll ?? 0, fmt: (v: number) => `${Math.round(v)}%` },
              ].map((t) => (
                <div key={t.label} className="rounded-2xl bg-muted/40 p-4">
                  <p className="text-[11px] font-bold text-muted-foreground">{t.label}</p>
                  <p className="text-xl font-black text-foreground tabular-nums mt-1">{t.fmt(Number(t.now) || 0)}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">antes: {t.fmt(Number(t.was) || 0)}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* ---- Recortes ---- */}
          {Object.entries(DIM_LABEL).map(([dim, meta]) => (
            <Card key={dim} title={meta.title} icon={meta.icon}>
              <div className="admin-wide-data admin-wide-data--six grid grid-cols-[1.3fr_0.7fr_0.7fr_0.7fr_0.8fr_0.8fr] gap-2 pb-2 border-b border-ink/10 text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                <span>Recorte</span><span>Visitas</span><span>Dados</span><span>Pagos</span><span>Conversão</span><span>Variação</span>
              </div>
              {(segs[dim] ?? []).map((s) => {
                const conv = rate(Number(s.paid), Number(s.sessions));
                const before = prevSegKey.get(`${dim}|${s.key}`);
                const convBefore = before ? rate(Number(before.paid), Number(before.sessions)) : 0;
                return (
                  <div key={s.key} className="admin-wide-data admin-wide-data--six grid grid-cols-[1.3fr_0.7fr_0.7fr_0.7fr_0.8fr_0.8fr] items-center gap-2 py-2 border-b border-ink/5 last:border-0">
                    <span className="text-xs font-bold text-foreground truncate" title={s.key}>{s.key}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{num(Number(s.sessions))}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{num(Number(s.checkouts))}</span>
                    <span className="text-xs font-black text-foreground tabular-nums">{num(Number(s.paid))}</span>
                    <span className="text-xs font-bold text-foreground tabular-nums">{pct(conv)}</span>
                    {before ? <Delta value={conv - convBefore} /> : <span className="text-xs text-muted-foreground">novo</span>}
                  </div>
                );
              })}
              {(segs[dim] ?? []).length === 0 ? <p className="py-4 text-xs text-muted-foreground">Sem dados no período.</p> : null}
            </Card>
          ))}

          {/* ---- Dia a dia ---- */}
          <Card title="Dia a dia do funil">
            <div className="admin-wide-data admin-wide-data--six grid grid-cols-[0.9fr_0.7fr_0.7fr_0.7fr_0.7fr_0.9fr] gap-2 pb-2 border-b border-ink/10 text-[10px] font-black uppercase tracking-wide text-muted-foreground">
              <span>Dia</span><span>Visitas</span><span>Dados</span><span>Enviados</span><span>Pagos</span><span>Conversão</span>
            </div>
            {(cur.timeseries ?? []).map((d) => (
              <div key={d.day} className="admin-wide-data admin-wide-data--six grid grid-cols-[0.9fr_0.7fr_0.7fr_0.7fr_0.7fr_0.9fr] items-center gap-2 py-2 border-b border-ink/5 last:border-0">
                <span className="text-xs font-bold text-foreground">{d.day.split("-").reverse().slice(0, 2).join("/")}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{num(Number(d.sessions))}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{num(Number(d.checkouts))}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{num(Number(d.submits))}</span>
                <span className="text-xs font-black text-foreground tabular-nums">{num(Number(d.paid))}</span>
                <span className="text-xs font-bold text-foreground tabular-nums">
                  {pct(rate(Number(d.paid), Number(d.sessions)))} · {brl(Number(d.revenue))}
                </span>
              </div>
            ))}
            {(cur.timeseries ?? []).length === 0 ? <p className="py-4 text-xs text-muted-foreground">Sem dados no período.</p> : null}
          </Card>
        </>
      ) : null}
    </div>
  );
};

export default FunilTab;
