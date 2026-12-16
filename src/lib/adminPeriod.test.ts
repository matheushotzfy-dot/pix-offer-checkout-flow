import { describe, expect, it } from "vitest";
import { inRange, periodRange, revenueSeries } from "./adminPeriod";

// 20/10/2026 01:00 em São Paulo = 04:00 UTC
const now = Date.parse("2026-10-20T04:00:00Z");

describe("períodos do admin (São Paulo)", () => {
  it("hoje começa à meia-noite de São Paulo", () => {
    expect(new Date(periodRange("today", now).from).toISOString()).toBe("2026-10-20T03:00:00.000Z");
  });
  it("venda às 23h de ontem (SP) conta em Ontem, não em Hoje", () => {
    const iso = "2026-10-20T02:30:00Z";
    expect(inRange(iso, periodRange("yesterday", now))).toBe(true);
    expect(inRange(iso, periodRange("today", now))).toBe(false);
  });
  it("7 dias inclui hoje e os 6 dias anteriores", () => {
    expect(inRange("2026-10-14T03:00:00Z", periodRange("7d", now))).toBe(true);
    expect(inRange("2026-10-14T02:59:00Z", periodRange("7d", now))).toBe(false);
  });
  it("gráfico de hoje tem 24 horas e soma em reais", () => {
    const s = revenueSeries([{ created_at: "2026-10-20T03:30:00Z", amount_cents: 6500 }], "today", now);
    expect(s).toHaveLength(24);
    expect(s[0]).toEqual({ label: "00h", revenue: 65 });
  });
});

import { formatRange, parseDateRange, periodDates, rangeDays, rangeMs } from "./adminPeriod";

describe("datas personalizadas do painel", () => {
  it("períodos prontos viram dias de calendário de São Paulo", () => {
    expect(periodDates("today", now)).toEqual({ from: "2026-10-20", to: "2026-10-20" });
    expect(periodDates("yesterday", now)).toEqual({ from: "2026-10-19", to: "2026-10-19" });
    expect(periodDates("7d", now)).toEqual({ from: "2026-10-14", to: "2026-10-20" });
  });
  it("aceita só datas válidas e ordena o intervalo", () => {
    expect(parseDateRange("2026-12-16", "2026-12-01")).toEqual({ from: "2026-12-01", to: "2026-12-16" });
    expect(parseDateRange("2026-12-01", null)).toBeNull();
    expect(parseDateRange("01/12/2026", "2026-12-16")).toBeNull();
  });
  it("conta os dois extremos e cobre o último dia inteiro em São Paulo", () => {
    const r = { from: "2026-12-01", to: "2026-12-16" };
    expect(rangeDays(r)).toBe(16);
    expect(new Date(rangeMs(r).from).toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(new Date(rangeMs(r).to).toISOString()).toBe("2026-12-17T03:00:00.000Z");
    expect(formatRange(r)).toBe("01/12 a 16/12/2026");
  });
});
