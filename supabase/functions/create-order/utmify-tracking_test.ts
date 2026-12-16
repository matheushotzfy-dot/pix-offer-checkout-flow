import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cleanUtmValue, utmifyTracking } from "../_shared/utmify-tracking.ts";

Deno.test("remove macros de campanha que o Meta não substituiu", () => {
  assertEquals(cleanUtmValue("{{campaign.name}}|{{campaign.id}}"), null);
  assertEquals(cleanUtmValue("{{adset.name}}"), null);
  assertEquals(cleanUtmValue("%7B%7Bad.name%7D%7D"), null);
});

Deno.test("preserva UTMs válidas e normaliza espaços", () => {
  assertEquals(utmifyTracking({
    utm_source: " FB ",
    utm_campaign: "CLARFIT 1-35|52578141182063",
    utm_medium: "{{adset.name}}|{{adset.id}}",
  }), {
    src: null,
    sck: null,
    utm_source: "FB",
    utm_medium: null,
    utm_campaign: "CLARFIT 1-35|52578141182063",
    utm_term: null,
    utm_content: null,
  });
});