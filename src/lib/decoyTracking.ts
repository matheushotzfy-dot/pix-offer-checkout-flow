// Telemetria anti-clone: registra quem PERMANECEU no site real.
//
// O evento `redirected` é disparado pelo script síncrono do <head> (index.html),
// antes do React existir. Aqui cobrimos o outro lado do funil: visitantes que
// não foram desviados para o domínio isca.
//
// Regras: uma chamada por sessão, fire-and-forget, jamais lança erro.
import { getSessionId } from "@/lib/upsellTracking";
import { readUtms } from "@/lib/utmStore";

const ONCE_KEY = "__decoy_stayed__";

const TRACK_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/track-decoy`;

export type DecoyDevice = "desktop" | "mobile" | "tablet" | "bot" | "unknown";

/** Classificação de dispositivo espelhando a lógica do script do <head>. */
export function detectDevice(ua = navigator.userAgent): DecoyDevice {
  const s = ua.toLowerCase();
  if (/bot|crawler|spider|crawling|facebookexternalhit|preview|lighthouse|headless/.test(s)) {
    return "bot";
  }
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(s)) return "tablet";
  // iPadOS 13+ se disfarça de Mac: só delata via touch points.
  if (/macintosh/.test(s) && (navigator.maxTouchPoints ?? 0) > 1) return "tablet";
  if (/mobile|iphone|ipod|android|windows phone/.test(s)) return "mobile";
  if (/windows|macintosh|linux|cros/.test(s)) return "desktop";
  return "unknown";
}

interface BeaconPayload {
  session_id: string;
  event: "stayed" | "decoy_hit";
  device: DecoyDevice;
  host: string;
  path: string;
  referrer: string | null;
  screen_w: number | null;
  utm_source: string | null;
}

function send(payload: BeaconPayload): void {
  try {
    const body = JSON.stringify(payload);
    // text/plain evita o "preflight" do navegador, que estava sendo bloqueado
    // e fazia o registro se perder. A função lê o corpo como JSON igual.
    if (navigator.sendBeacon) {
      navigator.sendBeacon(TRACK_URL, new Blob([body], { type: "text/plain" }));
      return;
    }
    void fetch(TRACK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* telemetria nunca quebra a navegação */
  }
}

/** Registra que o visitante ficou no site real (uma vez por sessão). */
export function trackStayedVisit(): void {
  if (typeof window === "undefined") return;
  try {
    if (sessionStorage.getItem(ONCE_KEY)) return;
    sessionStorage.setItem(ONCE_KEY, "1");
  } catch {
    /* modo privado: segue enviando */
  }

  let utmSource: string | null = null;
  try {
    utmSource = readUtms().utm_source ?? null;
  } catch {
    utmSource = null;
  }

  send({
    session_id: getSessionId(),
    event: "stayed",
    device: detectDevice(),
    host: window.location.hostname,
    path: window.location.pathname,
    referrer: document.referrer || null,
    screen_w: window.screen?.width ?? null,
    utm_source: utmSource,
  });
}
