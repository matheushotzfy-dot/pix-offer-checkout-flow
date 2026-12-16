export interface UtmifyTrackingSource {
  src?: unknown;
  sck?: unknown;
  utm_source?: unknown;
  utm_medium?: unknown;
  utm_campaign?: unknown;
  utm_term?: unknown;
  utm_content?: unknown;
}

export interface UtmifyTrackingParameters {
  src: string | null;
  sck: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
}

const INVALID_MACRO = /\{\{[^}]+\}\}|%7b%7b|\b(?:undefined|null)\b/i;

export function cleanUtmValue(value: unknown): string | null {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || INVALID_MACRO.test(normalized)) return null;
  return normalized.slice(0, 500);
}

/** Garante que nenhuma macro crua de anúncio seja enviada à UTMify. */
export function utmifyTracking(source: UtmifyTrackingSource): UtmifyTrackingParameters {
  return {
    src: cleanUtmValue(source.src),
    sck: cleanUtmValue(source.sck),
    utm_source: cleanUtmValue(source.utm_source),
    utm_medium: cleanUtmValue(source.utm_medium),
    utm_campaign: cleanUtmValue(source.utm_campaign),
    utm_term: cleanUtmValue(source.utm_term),
    utm_content: cleanUtmValue(source.utm_content),
  };
}