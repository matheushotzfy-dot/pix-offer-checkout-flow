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
