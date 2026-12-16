import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { ArrowDownRight, ArrowUpRight, Loader2, RefreshCw, Tags } from "lucide-react";

interface WindowStats {
  from: string;
  to: string;
  hours: number;
  trafficSessions: number;
  checkoutSessions: number;
  pixGenerated: number;
  paid: number;
  revenueCents: number;
  leadRate: number;
  conv: number;
  siteConv: number;
  siteToCheckout: number;
  siteToPix: number;
  ticketCents: number;
  revenuePerSessionCents: number;
  revenuePerVisitorCents: number;
  single: { pix: number; paid: number; revenueCents: number; conv: number; siteConv: number; shareOfPaid: number };
  byOffer: Array<{ offer: string; orders: number; paid: number; revenueCents: number }>;
}


interface Baseline {
  from?: string;
  to?: string;
  traffic_sessions?: number;
  checkout_sessions?: number;
  pix_generated?: number;
  paid?: number;
  revenue_cents?: number;
  by_offer?: Record<string, { orders: number; paid: number; revenue_cents: number }>;
}

interface PriceImpactResponse {
  experiment: {
    id: string;
    label: string;
    changedAt: string;
    oldPrices: Record<string, number>;
    newPrices: Record<string, number>;
    baseline: Baseline;
    notes: string | null;
  };
  before: WindowStats;
  after: WindowStats;
  deltas: Record<string, number>;
}

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const signed = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
/** Diferença absoluta entre duas taxas, em pontos percentuais. */
const pp = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)} p.p.`;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

const OFFER_LABEL: Record<string, string> = {
  single: "1 un.", duo: "2 un.", trio: "3 un.", mega: "5 un.", kit: "Kit pós-PIX",
};

interface CompareRowProps {
  label: string;
  before: string;
  after: string;
  delta?: number;
  /** Quando true, uma queda é ruim (vermelho). */
  higherIsBetter?: boolean;
}

const CompareRow = ({ label, before, after, delta, higherIsBetter = true }: CompareRowProps) => {
  const good = delta === undefined ? null : higherIsBetter ? delta >= 0 : delta <= 0;
  return (
    <div className="price-compare-row grid grid-cols-[1.3fr_1fr_1fr_0.9fr] items-center gap-2 py-2 border-b border-ink/5 last:border-0">
      <p className="text-xs font-bold text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground tabular-nums">{before}</p>
      <p className="text-sm font-extrabold text-foreground tabular-nums">{after}</p>
      {delta === undefined ? (
        <span className="text-xs text-muted-foreground">—</span>
      ) : (
        <span
          className={cn(
            "inline-flex items-center gap-1 justify-self-start rounded-lg px-2 py-1 text-[11px] font-black tabular-nums",
            good ? "bg-aqua/15 text-aqua" : "bg-destructive/10 text-destructive",
          )}
        >
          {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {signed(delta)}
        </span>
      )}
    </div>
  );
};

export const PriceImpactTab = () => {
  const [data, setData] = useState<PriceImpactResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res, error: fnError } = await supabase.functions.invoke<PriceImpactResponse>(
        "admin-price-impact",
        { body: {} },
      );
      if (fnError) throw fnError;
      setData(res ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar o impacto de preço.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const exp = data?.experiment;
  const b = data?.before;
  const a = data?.after;
  const d = data?.deltas;
  const baseline = exp?.baseline;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-stone">
          <Tags className="h-4 w-4" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em]">
            Impacto do reajuste de preços
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-ink/10 bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-muted"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Atualizar
        </button>
      </div>

      {error ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {exp ? (
        <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-paper">
          <p className="text-sm font-extrabold text-foreground">{exp.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Troca aplicada em {fmtDate(exp.changedAt)} (Brasília) · vale só para pedidos criados a partir daí.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.keys(exp.newPrices).map((k) => (
              <span
                key={k}
                className="rounded-xl border border-ink/10 bg-muted px-3 py-1.5 text-[11px] font-bold text-foreground"
              >
                {OFFER_LABEL[k] ?? k}: <span className="line-through opacity-60">{brl(exp.oldPrices[k] ?? 0)}</span>{" "}
                → {brl(exp.newPrices[k] ?? 0)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {baseline ? (
        <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
            Foto salva do dia da troca (00h BRT → mudança)
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ["Sessões no site", String(baseline.traffic_sessions ?? 0)],
              ["Sessões no checkout", String(baseline.checkout_sessions ?? 0)],
              ["PIX gerados", String(baseline.pix_generated ?? 0)],
              ["Pagos", String(baseline.paid ?? 0)],
              ["Receita", brl(baseline.revenue_cents ?? 0)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-muted p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone">{label}</p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-foreground">{value}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Conversão base (PIX → pago):{" "}
            <strong className="text-foreground">
              {pct((baseline.pix_generated ?? 0) > 0 ? (baseline.paid ?? 0) / (baseline.pix_generated ?? 1) : 0)}
            </strong>{" "}
            · Ticket base:{" "}
            <strong className="text-foreground">
              {brl((baseline.paid ?? 0) > 0 ? (baseline.revenue_cents ?? 0) / (baseline.paid ?? 1) : 0)}
            </strong>
          </p>
        </div>
      ) : null}

      {b && a && d ? (
        <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-paper">
          <div className="price-compare-head grid grid-cols-[1.3fr_1fr_1fr_0.9fr] gap-2 border-b border-ink/10 pb-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone">Métrica</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone">
              Antes ({b.hours.toFixed(1)}h)
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone">
              Depois ({a.hours.toFixed(1)}h)
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone">Variação</p>
          </div>

          <CompareRow label="Sessões no site (visitantes)" before={String(b.trafficSessions)} after={String(a.trafficSessions)} delta={d.trafficSessions} />
          <CompareRow label="Conversão do site (visitante → compra)" before={pct(b.siteConv)} after={pct(a.siteConv)} delta={d.siteConv} />
          <CompareRow label="Receita por visitante" before={brl(b.revenuePerVisitorCents)} after={brl(a.revenuePerVisitorCents)} delta={d.revenuePerVisitor} />
          <CompareRow label="Sessões no checkout" before={String(b.checkoutSessions)} after={String(a.checkoutSessions)} delta={d.checkoutSessions} />

          <CompareRow label="PIX gerados (leads)" before={String(b.pixGenerated)} after={String(a.pixGenerated)} delta={d.pixGenerated} />
          <CompareRow label="Taxa de lead (checkout → PIX)" before={pct(b.leadRate)} after={pct(a.leadRate)} delta={d.leadRate} />
          <CompareRow label="Pedidos pagos" before={String(b.paid)} after={String(a.paid)} delta={d.paid} />
          <CompareRow label="Conversão (PIX → pago)" before={pct(b.conv)} after={pct(a.conv)} delta={d.conv} />
          <CompareRow label="Ticket médio" before={brl(b.ticketCents)} after={brl(a.ticketCents)} delta={d.ticket} />
          <CompareRow label="Receita" before={brl(b.revenueCents)} after={brl(a.revenueCents)} delta={d.revenue} />
          <CompareRow
            label="Receita por sessão"
            before={brl(b.revenuePerSessionCents)}
            after={brl(a.revenuePerSessionCents)}
            delta={d.revenuePerSession}
          />

          <div
            className={cn(
              "mt-4 rounded-2xl p-4 text-sm font-bold",
              d.revenuePerSession >= 0 ? "bg-aqua/10 text-aqua" : "bg-destructive/10 text-destructive",
            )}
          >
            {a.paid + b.paid === 0
              ? "Ainda sem vendas suficientes para julgar — volte em algumas horas."
              : d.revenuePerSession >= 0
                ? `Positivo até agora: cada sessão de checkout está rendendo ${signed(d.revenuePerSession)} a mais mesmo com a conversão em ${pct(a.conv)}.`
                : `Negativo até agora: a receita por sessão caiu ${signed(d.revenuePerSession)} — o ganho de ticket não compensou a queda de conversão.`}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Janelas de mesma duração para comparação justa. Antes: {fmtDate(b.from)} → {fmtDate(b.to)}.
            Depois: {fmtDate(a.from)} → {fmtDate(a.to)}.
          </p>
        </div>
      ) : null}

      {b && a && d ? (
        <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
            Conversão do site · quem entra × quem compra
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              { t: "Antes do reajuste", s: b },
              { t: "Depois do reajuste", s: a },
            ].map(({ t, s }) => (
              <div key={t} className="rounded-2xl bg-muted p-4">
                <p className="text-xs font-extrabold text-foreground">{t}</p>
                <p className="mt-1 text-3xl font-black tabular-nums text-foreground">{pct(s.siteConv)}</p>
                <p className="text-[11px] text-muted-foreground">
                  {s.paid} compras em {s.trafficSessions} visitantes
                </p>
                <div className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                  <p>Visitante → checkout: <strong className="text-foreground">{pct(s.siteToCheckout)}</strong></p>
                  <p>Visitante → PIX gerado: <strong className="text-foreground">{pct(s.siteToPix)}</strong></p>
                  <p>PIX → pago: <strong className="text-foreground">{pct(s.conv)}</strong></p>
                  <p>Receita por visitante: <strong className="text-foreground">{brl(s.revenuePerVisitorCents)}</strong></p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-ink/10 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone">
              Diferença em pontos percentuais
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["Visitante → compra", a.siteConv - b.siteConv],
                ["Visitante → checkout", a.siteToCheckout - b.siteToCheckout],
                ["Visitante → PIX", a.siteToPix - b.siteToPix],
                ["PIX → pago", a.conv - b.conv],
              ].map(([label, diff]) => (
                <div key={label as string}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone">{label}</p>
                  <p
                    className={cn(
                      "mt-1 text-lg font-extrabold tabular-nums",
                      (diff as number) >= 0 ? "text-aqua" : "text-destructive",
                    )}
                  >
                    {pp(diff as number)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-muted p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
              Só a oferta de 1 kit (a que mudou de preço)
            </p>
            <div className="mt-2">
              <CompareRow label="Pagos de 1 kit" before={String(b.single.paid)} after={String(a.single.paid)} delta={d.singlePaid} />
              <CompareRow label="Conversão do site (1 kit)" before={pct(b.single.siteConv)} after={pct(a.single.siteConv)} delta={d.singleSiteConv} />
              <CompareRow label="PIX → pago (1 kit)" before={pct(b.single.conv)} after={pct(a.single.conv)} delta={d.singleConv} />
              <CompareRow label="Receita de 1 kit" before={brl(b.single.revenueCents)} after={brl(a.single.revenueCents)} />
              <CompareRow label="Fatia das vendas" before={pct(b.single.shareOfPaid)} after={pct(a.single.shareOfPaid)} delta={d.singleShare} />
            </div>
          </div>

          <div
            className={cn(
              "mt-4 rounded-2xl p-4 text-sm font-bold",
              a.revenuePerVisitorCents >= b.revenuePerVisitorCents
                ? "bg-aqua/10 text-aqua"
                : "bg-destructive/10 text-destructive",
            )}
          >
            {a.trafficSessions + b.trafficSessions === 0
              ? "Ainda sem visitantes suficientes para julgar."
              : a.revenuePerVisitorCents >= b.revenuePerVisitorCents
                ? `No saldo geral está positivo: a conversão do site foi de ${pct(b.siteConv)} para ${pct(a.siteConv)} (${pp(a.siteConv - b.siteConv)}) e cada visitante rende ${brl(a.revenuePerVisitorCents)} contra ${brl(b.revenuePerVisitorCents)} antes.`
                : `Atenção: a conversão do site foi de ${pct(b.siteConv)} para ${pct(a.siteConv)} (${pp(a.siteConv - b.siteConv)}) e cada visitante passou a render ${brl(a.revenuePerVisitorCents)} contra ${brl(b.revenuePerVisitorCents)} antes.`}
          </div>
        </div>
      ) : null}


      {a?.byOffer?.length || b?.byOffer?.length ? (
        (() => {
          const paidOf = (s?: WindowStats, offer?: string) =>
            s?.byOffer?.find((o) => o.offer === offer)?.paid ?? 0;
          const totalPaid = (s?: WindowStats) =>
            (s?.byOffer ?? []).filter((o) => o.offer !== "kit").reduce((t, o) => t + o.paid, 0);
          const bTotal = totalPaid(b);
          const aTotal = totalPaid(a);
          const share = (s: WindowStats | undefined, offer: string, total: number) =>
            total > 0 ? paidOf(s, offer) / total : 0;
          const multi = (s: WindowStats | undefined, total: number) =>
            total > 0 ? (paidOf(s, "duo") + paidOf(s, "trio") + paidOf(s, "mega")) / total : 0;
          const units = (s: WindowStats | undefined, total: number) =>
            total > 0
              ? (paidOf(s, "single") + paidOf(s, "duo") * 2 + paidOf(s, "trio") * 3 + paidOf(s, "mega") * 4) / total
              : 0;
          const rows: Array<[string, number, number]> = [
            ["1 un.", share(b, "single", bTotal), share(a, "single", aTotal)],
            ["2 un.", share(b, "duo", bTotal), share(a, "duo", aTotal)],
            ["3 un.", share(b, "trio", bTotal), share(a, "trio", aTotal)],
            ["5 un.", share(b, "mega", bTotal), share(a, "mega", aTotal)],
          ];
          const bMulti = multi(b, bTotal);
          const aMulti = multi(a, aTotal);
          return (
            <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-paper">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
                Mix de kits · antes x depois (fatia das vendas pagas)
              </p>
              <div className="mt-3 space-y-1">
                {rows.map(([label, bv, av]) => (
                  <CompareRow
                    key={label}
                    label={label}
                    before={pct(bv)}
                    after={pct(av)}
                    delta={bv > 0 ? av / bv - 1 : av > 0 ? 1 : 0}
                  />
                ))}
                <CompareRow
                  label="Levaram 2 ou mais kits"
                  before={pct(bMulti)}
                  after={pct(aMulti)}
                  delta={bMulti > 0 ? aMulti / bMulti - 1 : aMulti > 0 ? 1 : 0}
                />
                <CompareRow
                  label="Potes por venda"
                  before={units(b, bTotal).toFixed(2)}
                  after={units(a, aTotal).toFixed(2)}
                />
                <CompareRow
                  label="Ticket médio"
                  before={brl(b?.ticketCents ?? 0)}
                  after={brl(a?.ticketCents ?? 0)}
                  delta={d?.ticket}
                />
              </div>
              <div
                className={cn(
                  "mt-3 rounded-2xl p-3 text-xs font-bold",
                  aMulti >= bMulti ? "bg-aqua/10 text-aqua" : "bg-destructive/10 text-destructive",
                )}
              >
                {aTotal + bTotal === 0
                  ? "Ainda sem vendas pagas suficientes para comparar o mix."
                  : aMulti >= bMulti
                    ? `Está funcionando: ${pct(aMulti)} das vendas levam 2 ou mais kits, contra ${pct(bMulti)} antes (${pp(aMulti - bMulti)}).`
                    : `Ainda concentrado no kit de 1 kit: ${pct(aMulti)} levam 2 ou mais kits, contra ${pct(bMulti)} antes (${pp(aMulti - bMulti)}).`}
              </div>
              <div className="mt-3 space-y-2">
                {(a?.byOffer ?? []).map((o) => (
                  <div key={o.offer} className="flex items-center justify-between rounded-2xl bg-muted px-3 py-2">
                    <p className="text-xs font-bold text-foreground">{OFFER_LABEL[o.offer] ?? o.offer}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {o.paid}/{o.orders} pagos · {brl(o.revenueCents)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          );
        })()
      ) : null}

    </div>
  );
};

export default PriceImpactTab;
