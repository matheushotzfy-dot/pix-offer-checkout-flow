// Rastreamento de erros do lado do cliente.
// Objetivo: saber, por dia, onde estamos perdendo venda (JS quebrado, falha ao
// criar pedido, PIX que não gera, imagem que não carrega). Grava em
// public.error_logs — a policy pública só aceita source = "client".
import { supabase } from "@/integrations/supabase/client";

export type ErrorScope =
  | "js_runtime"
  | "unhandled_promise"
  | "resource_load"
  | "create_order"
  | "pix_generate"
  | "pix_copy"
  | "order_lookup"
  | "cep_lookup"
  | "tracking"
  | "postsell_pix"
  | "checkout_other";

interface LogInput {
  scope: ErrorScope;
  message: string;
  severity?: "error" | "warn";
  details?: Record<string, unknown> | null;
  orderId?: string | null;
}

const MAX_MESSAGE = 2000;
// Evita floodar o banco quando um erro dispara em loop de render.
const seen = new Map<string, number>();
const DEDUPE_MS = 60_000;

function shouldSkip(key: string): boolean {
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last < DEDUPE_MS) return true;
  seen.set(key, now);
  if (seen.size > 200) seen.clear();
  return false;
}

/** Registra um erro. Nunca lança — telemetria não pode quebrar o checkout. */
export function logClientError({ scope, message, severity = "error", details = null, orderId = null }: LogInput): void {
  try {
    const msg = String(message || "erro desconhecido").slice(0, MAX_MESSAGE);
    if (shouldSkip(`${scope}|${msg.slice(0, 120)}`)) return;

    void supabase
      .from("error_logs")
      .insert([{
        source: "client",
        scope,
        severity,
        message: msg,
        details: details ? JSON.parse(JSON.stringify(details)) : null,
        order_id: orderId,
        route: typeof window !== "undefined" ? window.location.pathname + window.location.search : null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 400) : null,
      }])
      .then(() => undefined, () => undefined);
  } catch {
    /* silencioso por design */
  }
}

let installed = false;

/**
 * Ruído conhecido que NÃO é problema do site:
 * - "Script error." → erro cross-origin sem detalhe (extensões, scripts de terceiros)
 * - postMessage/Java exception e window.webkit.messageHandlers → navegadores
 *   embutidos do Instagram/Facebook/TikTok, fora do nosso controle
 * - ResizeObserver loop → aviso benigno do próprio Chrome
 */
const NOISE = [
  /^script error\.?$/i,
  /error invoking postmessage/i,
  /java exception was raised/i,
  /window\.webkit\.messagehandlers/i,
  /resizeobserver loop/i,
  /^erro de javascript$/i,
];

const isNoise = (msg: string) => NOISE.some((re) => re.test(msg.trim()));

/** Bundle antigo em cache depois de um deploy: recarrega uma vez e segue. */
const STALE_RELOAD_KEY = "__stale_bundle_reload__";
const STALE_PATTERNS = [
  /is not defined/i,
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /chunkloaderror/i,
  /unexpected token '<'/i,
];

function recoverFromStaleBundle(message: string): boolean {
  if (!STALE_PATTERNS.some((re) => re.test(message))) return false;
  try {
    if (sessionStorage.getItem(STALE_RELOAD_KEY)) return false;
    sessionStorage.setItem(STALE_RELOAD_KEY, "1");
  } catch {
    return false;
  }
  // Recarrega sem cache para pegar o bundle novo — evita a tela quebrada
  // que aparecia para quem estava com a aba aberta durante um deploy.
  window.setTimeout(() => window.location.reload(), 50);
  return true;
}

/** Instala os handlers globais de erro (chamado uma vez no bootstrap). */
export function installErrorTracking(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  // Bots/crawlers (Meta, Google, previews) bloqueiam recursos e poluem o log.
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isBot = /bot|crawler|spider|preview|facebookexternalhit|headless|lighthouse|pingdom|gtmetrix/i.test(ua);

  // Imagens falham muito por conexão instável/requisição abortada mesmo com o
  // arquivo intacto no servidor. Tentamos recarregar uma vez (o cliente vê a
  // foto) e só registramos se a segunda tentativa também falhar.
  const imgRetried = new WeakSet<HTMLImageElement>();

  window.addEventListener("error", (event: ErrorEvent) => {
    const target = event.target as HTMLElement | null;
    // Falha de recurso (imagem/script/vídeo) não tem message — vem no target.
    if (target && target !== (window as unknown as HTMLElement) && "tagName" in target) {
      const src = (target as HTMLImageElement | HTMLScriptElement).src || "";
      if (src) {
        // Só registramos recursos próprios e de visitantes reais.
        const sameOrigin = src.startsWith("/") || src.startsWith(window.location.origin);
        if (isBot || !sameOrigin) return;

        if (target.tagName === "IMG") {
          const img = target as HTMLImageElement;
          if (!imgRetried.has(img)) {
            imgRetried.add(img);
            const bust = src.includes("?") ? `${src}&r=1` : `${src}?r=1`;
            window.setTimeout(() => { img.src = bust; }, 400);
            return; // não polui o log na primeira falha
          }
        }

        logClientError({
          scope: "resource_load",
          severity: "warn",
          message: `Falha ao carregar ${target.tagName.toLowerCase()}: ${src.slice(0, 300)}`,
        });
        return;
      }
    }

    const message = event.message || "Erro de JavaScript";
    if (recoverFromStaleBundle(message) || isNoise(message) || isBot) return;

    logClientError({
      scope: "js_runtime",
      message,
      details: {
        file: event.filename || null,
        line: event.lineno || null,
        column: event.colno || null,
        stack: event.error instanceof Error ? event.error.stack?.slice(0, 1500) : null,
      },
    });
  }, true);

  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason).slice(0, 500);
    if (recoverFromStaleBundle(message) || isNoise(message) || isBot) return;
    logClientError({
      scope: "unhandled_promise",
      message,
      details: { stack: reason instanceof Error ? reason.stack?.slice(0, 1500) : null },
    });
  });
}
