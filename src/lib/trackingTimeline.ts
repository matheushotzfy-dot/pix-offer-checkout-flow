// Shared planning rules: the website and scheduled jobs must use one timeline.
import { getHubsForState } from "@/data/logisticsHubs";
import { buildTimeline as sharedBuildTimeline } from "../../supabase/functions/_shared/tracking-timeline";
export * from "../../supabase/functions/_shared/tracking-timeline";
export type StepKind = "ok" | "alert" | "fail";
export function buildTimeline(paidAt: Date, city: string, state: string) {
  return sharedBuildTimeline(paidAt, city, state, getHubsForState(state));
}
