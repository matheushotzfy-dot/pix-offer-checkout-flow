import { useMemo, useState } from "react";
import { Flame, MousePointerClick, X } from "lucide-react";
import { brl, brlCompact, pct } from "@/lib/admin/format";
import { cn } from "@/lib/utils";

export interface HourDowCell {
  dow: number;
  hour: number;
  count: number;
  pix: number;
  paid: number;
  revenue: number;
}

type Metric = "revenue" | "paid" | "pix" | "conv" | "ticket";

const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DOW_FULL = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const METRICS: Array<{ id: Metric; label: string }> = [
  { id: "revenue", label: "Receita" },
  { id: "paid", label: "Vendas" },
  { id: "pix", label: "PIX gerados" },
  { id: "conv", label: "Conversão" },
  { id: "ticket", label: "Ticket médio" },
];

const emptyCell = (dow: number, hour: number): HourDowCell => ({ dow, hour, count: 0, pix: 0, paid: 0, revenue: 0 });

const metricValue = (c: HourDowCell, m: Metric): number => {
  if (m === "revenue") return c.revenue;
  if (m === "paid") return c.paid;
  if (m === "pix") return c.pix;
  if (m === "conv") return c.pix > 0 ? c.paid / c.pix : 0;
  return c.paid > 0 ? c.revenue / c.paid : 0;
};

const metricFormat = (v: number, m: Metric): string => {
  if (m === "revenue" || m === "ticket") return brlCompact(v);
  if (m === "conv") return pct(v);
  return String(v);
};

const sumCells = (cells: HourDowCell[]): HourDowCell => cells.reduce(
  (a, c) => ({ dow: -1, hour: -1, count: a.count + c.count, pix: a.pix + c.pix, paid: a.paid + c.paid, revenue: a.revenue + c.revenue }),
  emptyCell(-1, -1),
);

interface Selection { dow: number | null; hour: number | null }

interface Props { data: HourDowCell[] }

export const HourDowHeatmap = ({ data }: Props) => {
  const [metric, setMetric] = useState<Metric>("revenue");
  const [sel, setSel] = useState<Selection>({ dow: null, hour: null });

  const grid = useMemo(() => {
    const map = new Map<string, HourDowCell>();
    for (const c of data) map.set(`${c.dow}-${c.hour}`, c);
    return (dow: number, hour: number) => map.get(`${dow}-${hour}`) ?? emptyCell(dow, hour);
  }, [data]);

  const total = useMemo(() => sumCells(data), [data]);

  const max = useMemo(() => {
    let m = 0;
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        // Slots com amostra minúscula distorcem a escala de conversão/ticket.
        const c = grid(d, h);
        if ((metric === "conv" || metric === "ticket") && c.pix < 3) continue;
        m = Math.max(m, metricValue(c, metric));
      }
    }
    return m;
  }, [grid, metric]);

  const byHour = useMemo(
    () => Array.from({ length: 24 }, (_, h) => ({ ...sumCells(Array.from({ length: 7 }, (_, d) => grid(d, h))), hour: h })),
    [grid],
  );
  const byDow = useMemo(
    () => Array.from({ length: 7 }, (_, d) => ({ ...sumCells(Array.from({ length: 24 }, (_, h) => grid(d, h))), dow: d })),
    [grid],
  );

  const topSlots = useMemo(
    () => [...data].filter((c) => c.paid > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    [data],
  );

  const detail = useMemo(() => {
    if (sel.dow !== null && sel.hour !== null) {
      const c = grid(sel.dow, sel.hour);
      return { title: `${DOW_FULL[sel.dow]} · ${String(sel.hour).padStart(2, "0")}h–${String(sel.hour).padStart(2, "0")}:59`, cell: c, share: total.revenue > 0 ? c.revenue / total.revenue : 0 };
    }
    if (sel.dow !== null) {
      const c = byDow[sel.dow];
      return { title: `${DOW_FULL[sel.dow]} · dia inteiro`, cell: c as HourDowCell, share: total.revenue > 0 ? c.revenue / total.revenue : 0 };
    }
    if (sel.hour !== null) {
      const c = byHour[sel.hour];
      return { title: `${String(sel.hour).padStart(2, "0")}h · todos os dias`, cell: c as HourDowCell, share: total.revenue > 0 ? c.revenue / total.revenue : 0 };
    }
    return null;
  }, [sel, grid, byDow, byHour, total]);

  const bestHour = useMemo(() => [...byHour].sort((a, b) => b.revenue - a.revenue)[0], [byHour]);
  const bestDow = useMemo(() => [...byDow].sort((a, b) => b.revenue - a.revenue)[0], [byDow]);

  const toggleCell = (d: number, h: number) =>
    setSel((s) => (s.dow === d && s.hour === h ? { dow: null, hour: null } : { dow: d, hour: h }));

  return (
    <div className="space-y-4">
      {/* Controles */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-cobalt-soft/60">
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMetric(m.id)}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors",
                metric === m.id ? "bg-card text-cobalt-shadow shadow-paper" : "text-stone hover:text-ink",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-stone inline-flex items-center gap-1">
          <MousePointerClick className="h-3 w-3" /> clique numa célula, hora ou dia para detalhar
        </p>
      </div>

      {/* Grade */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="min-w-[760px]">
          <div className="grid items-center" style={{ gridTemplateColumns: "52px repeat(24, 1fr) 62px", gap: 2 }}>
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <button
                key={`h-${h}`}
                type="button"
                onClick={() => setSel((s) => (s.hour === h && s.dow === null ? { dow: null, hour: null } : { dow: null, hour: h }))}
                className={cn(
                  "text-[9px] font-mono text-center rounded py-0.5 transition-colors",
                  sel.hour === h ? "bg-cobalt text-white" : "text-stone hover:bg-cobalt-soft",
                )}
              >
                {h}
              </button>
            ))}
            <div className="text-[9px] text-stone text-right font-bold uppercase tracking-wider">Total</div>

            {DOW.map((label, d) => (
              <div key={`row-${d}`} className="contents">
                <button
                  type="button"
                  onClick={() => setSel((s) => (s.dow === d && s.hour === null ? { dow: null, hour: null } : { dow: d, hour: null }))}
                  className={cn(
                    "text-[10px] font-bold rounded py-1 transition-colors",
                    sel.dow === d ? "bg-cobalt text-white" : "text-stone hover:bg-cobalt-soft",
                  )}
                >
                  {label}
                </button>
                {Array.from({ length: 24 }, (_, h) => {
                  const c = grid(d, h);
                  const v = metricValue(c, metric);
                  const thin = (metric === "conv" || metric === "ticket") && c.pix < 3;
                  const intensity = max > 0 && !thin ? Math.min(1, v / max) : 0;
                  const active = sel.dow === d && sel.hour === h;
                  const inSel = (sel.dow === d && sel.hour === null) || (sel.hour === h && sel.dow === null);
                  return (
                    <button
                      key={`c-${d}-${h}`}
                      type="button"
                      onClick={() => toggleCell(d, h)}
                      title={`${DOW_FULL[d]} ${String(h).padStart(2, "0")}h · ${c.paid} vendas · ${brl(c.revenue)} · ${c.pix} PIX`}
                      className={cn(
                        "rounded aspect-square transition-transform hover:scale-[1.12] hover:z-10 relative",
                        active && "ring-2 ring-ink ring-offset-1 ring-offset-card scale-[1.12] z-10",
                        inSel && "ring-1 ring-cobalt/50",
                      )}
                      style={{ background: `hsl(var(--cobalt) / ${0.06 + intensity * 0.88})` }}
                    />
                  );
                })}
                <div className="text-[10px] text-right font-mono text-ink/70 tabular-nums">
                  {metricFormat(metricValue(byDow[d] as HourDowCell, metric), metric)}
                </div>
              </div>
            ))}

            {/* Rodapé com total por hora */}
            <div className="text-[9px] text-stone font-bold uppercase tracking-wider">Total</div>
            {byHour.map((h) => (
              <div key={`t-${h.hour}`} className="text-[8px] text-center font-mono text-ink/60 tabular-nums truncate">
                {metric === "revenue" || metric === "ticket"
                  ? (() => {
                      const reais = metricValue(h as HourDowCell, metric) / 100;
                      if (reais <= 0) return "";
                      return reais >= 1000 ? `${(reais / 1000).toFixed(1)}k` : Math.round(reais);
                    })()
                  : metric === "conv"
                    ? (h.pix >= 3 ? `${Math.round((h.paid / h.pix) * 100)}` : "")
                    : (metricValue(h as HourDowCell, metric) || "")}
              </div>
            ))}
            <div />
          </div>

          {/* Legenda */}
          <div className="flex items-center gap-2 mt-3">
            <span className="text-[10px] text-stone">menos</span>
            {[0.06, 0.25, 0.45, 0.65, 0.94].map((a) => (
              <span key={a} className="h-3 w-6 rounded" style={{ background: `hsl(var(--cobalt) / ${a})` }} />
            ))}
            <span className="text-[10px] text-stone">mais</span>
            <span className="text-[10px] text-stone ml-auto">
              escala: {METRICS.find((m) => m.id === metric)?.label} · máx {metricFormat(max, metric)}
            </span>
          </div>
        </div>
      </div>

      {/* Detalhe da seleção */}
      {detail ? (
        <div className="rounded-2xl border border-cobalt/25 bg-cobalt-soft/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-lg text-ink">{detail.title}</p>
            <button type="button" onClick={() => setSel({ dow: null, hour: null })} className="text-stone hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-3">
            {[
              { l: "Receita", v: brl(detail.cell.revenue) },
              { l: "Vendas pagas", v: String(detail.cell.paid) },
              { l: "PIX gerados", v: String(detail.cell.pix) },
              { l: "Conversão", v: detail.cell.pix > 0 ? pct(detail.cell.paid / detail.cell.pix) : "—" },
              { l: "Ticket médio", v: detail.cell.paid > 0 ? brl(detail.cell.revenue / detail.cell.paid) : "—" },
            ].map((x) => (
              <div key={x.l} className="bg-card rounded-xl p-3 border border-ink/10">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-stone">{x.l}</p>
                <p className="font-display text-base text-ink mt-0.5 tabular-nums">{x.v}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-stone mt-2">
            {pct(detail.share)} de toda a receita do período selecionado.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-ink/10 bg-card p-4">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-stone">Melhor hora</p>
            <p className="font-display text-lg text-ink mt-0.5">
              {bestHour && bestHour.revenue > 0 ? `${String(bestHour.hour).padStart(2, "0")}h` : "—"}
            </p>
            <p className="text-[11px] text-stone">{bestHour ? `${brl(bestHour.revenue)} · ${bestHour.paid} vendas` : ""}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-card p-4">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-stone">Melhor dia</p>
            <p className="font-display text-lg text-ink mt-0.5">
              {bestDow && bestDow.revenue > 0 ? DOW_FULL[bestDow.dow] : "—"}
            </p>
            <p className="text-[11px] text-stone">{bestDow ? `${brl(bestDow.revenue)} · ${bestDow.paid} vendas` : ""}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-card p-4">
            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-stone inline-flex items-center gap-1">
              <Flame className="h-3 w-3 text-cobalt-shadow" /> Top 5 slots
            </p>
            <ul className="mt-1 space-y-0.5">
              {topSlots.length === 0 ? <li className="text-[11px] text-stone">Sem vendas no período</li> : topSlots.map((c) => (
                <li key={`${c.dow}-${c.hour}`}>
                  <button
                    type="button"
                    onClick={() => toggleCell(c.dow, c.hour)}
                    className="w-full flex items-center justify-between gap-2 text-[11px] text-ink hover:text-cobalt-shadow"
                  >
                    <span className="truncate">{DOW[c.dow]} {String(c.hour).padStart(2, "0")}h</span>
                    <span className="font-mono tabular-nums text-stone">{brlCompact(c.revenue)} · {c.paid}v</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
