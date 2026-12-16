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
