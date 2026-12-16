/** Períodos do painel admin, sempre no fuso de São Paulo. */
export type Period = "today" | "yesterday" | "7d" | "30d";
export const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Hoje" }, { key: "yesterday", label: "Ontem" }, { key: "7d", label: "7 dias" }, { key: "30d", label: "30 dias" },
];

const SP_OFFSET_MS = 3 * 3_600_000; // America/Sao_Paulo = UTC-3 (sem horário de verão)
const DAY = 86_400_000;

/** Início da meia-noite de São Paulo para o dia de `now`, em ms UTC. */
export const spMidnight = (now: number) => Math.floor((now - SP_OFFSET_MS) / DAY) * DAY + SP_OFFSET_MS;

/** Intervalo [from, to) em ms UTC. */
export function periodRange(period: Period, now = Date.now()): { from: number; to: number } {
  const today = spMidnight(now);
  if (period === "today") return { from: today, to: today + DAY };
  if (period === "yesterday") return { from: today - DAY, to: today };
  const days = period === "7d" ? 7 : 30;
  return { from: today - (days - 1) * DAY, to: today + DAY };
}

export const inRange = (iso: string, r: { from: number; to: number }) => {
  const t = Date.parse(iso);
  return t >= r.from && t < r.to;
};

/** Pontos do gráfico: por hora em períodos de 1 dia, por dia nos demais. */
export function revenueSeries(paid: { created_at: string; amount_cents: number }[], period: Period, now = Date.now()) {
  const r = periodRange(period, now);
  const hourly = period === "today" || period === "yesterday";
  const step = hourly ? 3_600_000 : DAY;
  const pts: { label: string; revenue: number }[] = [];
  for (let t = r.from; t < r.to; t += step) {
    const d = new Date(t - SP_OFFSET_MS);
    pts.push({ label: hourly ? `${String(d.getUTCHours()).padStart(2, "0")}h` : `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`, revenue: 0 });
  }
  for (const p of paid) if (inRange(p.created_at, r)) pts[Math.floor((Date.parse(p.created_at) - r.from) / step)].revenue += p.amount_cents / 100;
  return pts;
}

/** Intervalo de dias de calendário (fuso de São Paulo), inclusivo: "YYYY-MM-DD". */
export interface DateRange { from: string; to: string }
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayString = (ms: number) => new Date(ms - SP_OFFSET_MS).toISOString().slice(0, 10);

/** Dias cobertos por um período pronto (hoje, ontem, 7 ou 30 dias). */
export function periodDates(period: Period, now = Date.now()): DateRange {
  const r = periodRange(period, now);
  return { from: dayString(r.from), to: dayString(r.to - 1) };
}

/** Valida datas vindas do endereço da página; devolve null quando não formam um intervalo. */
export function parseDateRange(from: string | null, to: string | null): DateRange | null {
  if (!from || !to || !DAY_RE.test(from) || !DAY_RE.test(to)) return null;
  if (Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`))) return null;
  return from <= to ? { from, to } : { from: to, to: from };
}

/** Quantos dias o intervalo cobre, contando os dois extremos. */
export const rangeDays = (r: DateRange) => Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / DAY) + 1;

/** Intervalo [from, to) em ms UTC de um intervalo de dias de São Paulo. */
export const rangeMs = (r: DateRange) => ({ from: Date.parse(`${r.from}T00:00:00Z`) + SP_OFFSET_MS, to: Date.parse(`${r.to}T00:00:00Z`) + SP_OFFSET_MS + DAY });

/** "16/12" ou "01/12 a 16/12/2026" para mostrar o intervalo escolhido. */
export function formatRange(r: DateRange): string {
  const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return r.from === r.to ? `${br(r.from)}/${r.from.slice(0, 4)}` : `${br(r.from)} a ${br(r.to)}/${r.to.slice(0, 4)}`;
}
