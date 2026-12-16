// All helpers work in BRT (America/Sao_Paulo, UTC-3, no DST since 2019).
const BRT_OFFSET_MS = 3 * 3600_000;

// Returns the UTC instant that corresponds to 00:00 BRT of the given BRT day offset from "now".
const brtStartOfDay = (dayOffset = 0): Date => {
  const now = new Date();
  const brtNow = new Date(now.getTime() - BRT_OFFSET_MS);
  const startUtcMs =
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate() + dayOffset) +
    BRT_OFFSET_MS;
  return new Date(startUtcMs);
};

const brtStartOfMonth = (monthOffset = 0): Date => {
  const now = new Date();
  const brtNow = new Date(now.getTime() - BRT_OFFSET_MS);
  const startUtcMs =
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth() + monthOffset, 1) + BRT_OFFSET_MS;
  return new Date(startUtcMs);
};

// Monday = start of the week in BRT.
const brtStartOfWeek = (weekOffset = 0): Date => {
  const now = new Date();
  const brtNow = new Date(now.getTime() - BRT_OFFSET_MS);
  const dow = brtNow.getUTCDay(); // 0..6 (0 = Sunday)
  const daysFromMonday = (dow + 6) % 7;
  const startUtcMs =
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate() - daysFromMonday + weekOffset * 7) +
    BRT_OFFSET_MS;
  return new Date(startUtcMs);
};

export interface Range { from: string; to: string; label: string }

export type ComparePreset =
  | "today_vs_yesterday"
  | "this_week_vs_last"
  | "last_7_vs_prev_7"
  | "this_month_vs_last"
  | "last_30_vs_prev_30"
  | "custom";

export const buildComparePreset = (preset: ComparePreset): { a: Range; b: Range } => {
  const nowIso = new Date().toISOString();
  switch (preset) {
    case "today_vs_yesterday": {
      const startToday = brtStartOfDay(0);
      const startYesterday = brtStartOfDay(-1);
      return {
        a: { from: startToday.toISOString(), to: nowIso, label: "Hoje (BRT)" },
        b: { from: startYesterday.toISOString(), to: startToday.toISOString(), label: "Ontem (BRT)" },
      };
    }
    case "this_week_vs_last": {
      const startThis = brtStartOfWeek(0);
      const startLast = brtStartOfWeek(-1);
      return {
        a: { from: startThis.toISOString(), to: nowIso, label: "Esta semana" },
        b: { from: startLast.toISOString(), to: startThis.toISOString(), label: "Semana passada" },
      };
    }
    case "last_7_vs_prev_7": {
      const now = new Date();
      const aFrom = new Date(now.getTime() - 7 * 86_400_000);
      const bFrom = new Date(now.getTime() - 14 * 86_400_000);
      return {
        a: { from: aFrom.toISOString(), to: nowIso, label: "Últimos 7 dias" },
        b: { from: bFrom.toISOString(), to: aFrom.toISOString(), label: "7 dias anteriores" },
      };
    }
    case "this_month_vs_last": {
      const startThis = brtStartOfMonth(0);
      const startLast = brtStartOfMonth(-1);
      return {
        a: { from: startThis.toISOString(), to: nowIso, label: "Este mês" },
        b: { from: startLast.toISOString(), to: startThis.toISOString(), label: "Mês passado" },
      };
    }
    case "last_30_vs_prev_30": {
      const now = new Date();
      const aFrom = new Date(now.getTime() - 30 * 86_400_000);
      const bFrom = new Date(now.getTime() - 60 * 86_400_000);
      return {
        a: { from: aFrom.toISOString(), to: nowIso, label: "Últimos 30 dias" },
        b: { from: bFrom.toISOString(), to: aFrom.toISOString(), label: "30 dias anteriores" },
      };
    }
    case "custom":
    default: {
      const startToday = brtStartOfDay(0);
      const startYesterday = brtStartOfDay(-1);
      return {
        a: { from: startToday.toISOString(), to: nowIso, label: "Período A" },
        b: { from: startYesterday.toISOString(), to: startToday.toISOString(), label: "Período B" },
      };
    }
  }
};

// Convert a `YYYY-MM-DD` picker value (interpreted as BRT day) to an ISO instant.
export const brtDayInputToIso = (value: string, endOfDay = false): string => {
  const [y, m, d] = value.split("-").map(Number);
  const ms = Date.UTC(y, (m || 1) - 1, d || 1) + BRT_OFFSET_MS + (endOfDay ? 86_400_000 - 1 : 0);
  return new Date(ms).toISOString();
};

// Convert an ISO instant back to `YYYY-MM-DD` in BRT for a date input default value.
export const isoToBrtDayInput = (iso: string): string => {
  const d = new Date(iso);
  const brt = new Date(d.getTime() - BRT_OFFSET_MS);
  return brt.toISOString().slice(0, 10);
};
