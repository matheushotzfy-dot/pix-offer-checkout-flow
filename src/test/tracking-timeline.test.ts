import { describe, expect, it } from "vitest";
import { computeMilestones, buildTimeline, toBrasilia } from "../../supabase/functions/_shared/tracking-timeline";
import { getHubsForState } from "@/data/logisticsHubs";
import { buildTimeline as websiteTimeline } from "@/lib/trackingTimeline";

describe("Jornada Vivenpro", () => {
  it("presume ausência apenas ao terminar cada dia previsto e emite no terceiro dia", () => {
    const m = computeMilestones("2026-12-04T12:00:00Z", "SC");
    expect(m.attempt1Fail.toISOString()).toBe("2026-12-10T18:00:00.000Z");
    expect(m.attempt2Fail.toISOString()).toBe("2026-12-11T18:00:00.000Z");
    expect(m.attempt3Fail.toISOString()).toBe("2026-12-14T18:00:00.000Z");
    expect(m.refundScheduled.getTime()).toBe(m.attempt3Fail.getTime());
  });
  it("mantém datas e paradas idênticas no site e nas mensagens em todas as UFs", () => {
    const states = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
    for (const state of states) {
      const paid = toBrasilia(new Date("2026-12-04T19:01:00Z"));
      const server = buildTimeline(paid, "Destino", state, getHubsForState(state));
      expect(websiteTimeline(paid, "Destino", state)).toEqual(server);
      for (let i=1; i<server.length; i++) expect(server[i].date.getTime()).toBeGreaterThanOrEqual(server[i-1].date.getTime());
    }
  });
});
