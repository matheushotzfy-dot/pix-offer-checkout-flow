// Rastreamento avançado do funil — cada passo do visitante vira uma linha em
// `public.funnel_events`, permitindo medir com precisão o impacto de qualquer
// mudança (preço, oferta, layout) sobre a conversão real do site.
//
// Etapas canônicas (ordem do funil):
//   site_view       -> abriu a página inicial
//   offer_view      -> a lista de combos ficou visível
//   offer_select    -> escolheu um combo
//   checkout_view   -> abriu a tela de dados
//   checkout_start  -> começou a preencher o formulário
//   address_ok      -> endereço resolvido pelo CEP
//   checkout_submit -> enviou o formulário
//   pix_view        -> viu o PIX gerado
//   pix_copy        -> copiou o código PIX
//   paid            -> derivado do status do pedido (não é evento do cliente)
//
// Eventos auxiliares (não fazem parte da escada, mas entram no diagnóstico):
//   scroll_depth, cta_click, offer_details, form_error, order_error,
//   postsell_view, thankyou_view, tracking_view, exit
//
// Regras: nunca pode quebrar a página. Tudo é fire-and-forget e envolto em
// try/catch. Nenhum dado pessoal é gravado aqui.
import { supabase } from "@/integrations/supabase/client";
import { readUtms } from "@/lib/utmStore";
import { getSessionId } from "@/lib/upsellTracking";
import { PRICE_TABLE_ID, UMBRELLA_BUMP_ID } from "@/data/product";

export type FunnelStep =
  | "site_view"
  | "offer_view"
  | "offer_select"
  | "checkout_view"
  | "checkout_start"
  | "address_ok"
  | "checkout_submit"
  | "pix_view"
  | "pix_copy"
  | "scroll_depth"
  | "cta_click"
  | "offer_details"
  | "form_error"
  | "order_error"
  | "postsell_view"
  | "postsell_accept"
  | "postsell_decline"
  | "thankyou_view"
  | "tracking_view"
  | "exit";

export interface FunnelEventInput {
  step: FunnelStep;
  offerType?: string | null;
  valueCents?: number | null;
  orderId?: string | null;
  props?: Record<string, unknown> | null;
}

const VISITOR_KEY = "__fm_vid__";
const START_KEY = "__fm_sstart__";

/** Id persistente do visitante (sobrevive entre sessões, sem dado pessoal). */
export function getVisitorId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const vid = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, vid);
    return vid;
  } catch {
    return "anon";
  }
}

function sessionStart(): number {
  if (typeof window === "undefined") return Date.now();
  try {
    const raw = sessionStorage.getItem(START_KEY);
    if (raw) return Number(raw) || Date.now();
    const now = Date.now();
    sessionStorage.setItem(START_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

interface Env {
  device: string;
  os: string;
  browser: string;
}

function detectEnv(): Env {
  if (typeof navigator === "undefined") return { device: "Desconhecido", os: "Desconhecido", browser: "Desconhecido" };
  const ua = navigator.userAgent.toLowerCase();

  let device = "Outro";
  let os = "Outro";
  if (/ipad/.test(ua)) { device = "Tablet"; os = "iOS"; }
  else if (/iphone|ipod/.test(ua)) { device = "Mobile"; os = "iOS"; }
  else if (/android/.test(ua)) { device = /mobile/.test(ua) ? "Mobile" : "Tablet"; os = "Android"; }
  else if (/windows/.test(ua)) { device = "Desktop"; os = "Windows"; }
  else if (/macintosh|mac os x/.test(ua)) { device = "Desktop"; os = "macOS"; }
  else if (/linux|cros/.test(ua)) { device = "Desktop"; os = "Linux"; }

  let browser = "Outro";
  if (/fban|fbav|fb_iab/.test(ua)) browser = "Facebook App";
  else if (/instagram/.test(ua)) browser = "Instagram App";
  else if (/tiktok|bytedance/.test(ua)) browser = "TikTok App";
  else if (/edg\//.test(ua)) browser = "Edge";
  else if (/opr\/|opera/.test(ua)) browser = "Opera";
  else if (/chrome|crios/.test(ua)) browser = "Chrome";
  else if (/firefox|fxios/.test(ua)) browser = "Firefox";
  else if (/safari/.test(ua)) browser = "Safari";

  return { device, os, browser };
}

let cachedEnv: Env | null = null;
function env(): Env {
  if (!cachedEnv) cachedEnv = detectEnv();
  return cachedEnv;
}

/** Etapas que só podem ser contadas uma vez por sessão (denominador limpo). */
const ONCE: ReadonlySet<string> = new Set<string>([
  "site_view", "offer_view", "checkout_view", "checkout_start",
  "address_ok", "pix_view", "postsell_view", "thankyou_view", "tracking_view",
]);
const sent = new Set<string>();

/** Dedupe resistente a recarregamento: guarda a marca na própria sessão. */
function alreadySent(key: string): boolean {
  if (sent.has(key)) return true;
  sent.add(key);
  try {
    const k = `__fm_once__${key}`;
    if (sessionStorage.getItem(k)) return true;
    sessionStorage.setItem(k, "1");
  } catch {
    /* sem storage: o Set em memória já evita a maioria das repetições */
  }
  return false;
}

function payload(input: FunnelEventInput) {
  const utms = (readUtms() ?? {}) as Record<string, string | null>;
  const e = env();
  return {
    visitor_id: getVisitorId(),
    session_id: getSessionId(),
    step: input.step,
    page: typeof window !== "undefined" ? window.location.pathname.slice(0, 120) : null,
    device: e.device,
    os: e.os,
    browser: e.browser,
    offer_type: input.offerType ?? null,
    value_cents: typeof input.valueCents === "number" ? Math.round(input.valueCents) : null,
    order_id: input.orderId ?? null,
    referrer: typeof document !== "undefined" ? (document.referrer || null)?.slice(0, 300) ?? null : null,
    utm_source: utms.utm_source ?? null,
    utm_medium: utms.utm_medium ?? null,
    utm_campaign: utms.utm_campaign ?? null,
    utm_content: utms.utm_content ?? null,
    utm_term: utms.utm_term ?? null,
    ms_since_start: Math.min(Math.max(Date.now() - sessionStart(), 0), 86_400_000),
    // A tabela de preços vigente viaja em todo evento: permite comparar
    // conversão e ticket entre tabelas sem depender da data do evento.
    props: { ...(input.props ?? {}), price_table: PRICE_TABLE_ID, bump_offer_id: UMBRELLA_BUMP_ID } as Record<string, unknown>,
  };
}

/** Registra um passo do funil. Nunca lança. */
export function trackFunnel(input: FunnelEventInput): void {
  if (typeof window === "undefined") return;
  try {
    if (ONCE.has(input.step) && alreadySent(`${input.step}:${getSessionId()}`)) return;
    void supabase.from("funnel_events").insert(payload(input) as never).then(({ error }) => {
      if (error) console.warn("trackFunnel", input.step, error.message);
    });
  } catch {
    /* nunca quebra a página */
  }
}

/** Versão resiliente para o unload da página (fetch keepalive). */
export function trackFunnelBeacon(input: FunnelEventInput): void {
  if (typeof window === "undefined") return;
  try {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
    if (!url || !key) return;
    void fetch(`${url}/rest/v1/funnel_events`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(payload(input)),
    }).catch(() => {});
  } catch {
    /* silencioso */
  }
}

/**
 * Observa a profundidade de rolagem e registra 25/50/75/100% uma vez cada,
 * mais um evento `exit` com a profundidade máxima quando a aba é fechada.
 * Retorna a função de limpeza (usar no cleanup do useEffect).
 */
export function watchScrollDepth(page: string): () => void {
  if (typeof window === "undefined") return () => {};
  const marks = [25, 50, 75, 100];
  const fired = new Set<number>();
  let max = 0;

  const onScroll = () => {
    const doc = document.documentElement;
    const total = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const pct = Math.min(100, Math.round((window.scrollY / total) * 100));
    if (pct > max) max = pct;
    for (const m of marks) {
      if (pct >= m && !fired.has(m)) {
        fired.add(m);
        trackFunnel({ step: "scroll_depth", props: { scroll: m, page } });
      }
    }
  };

  // O `exit` é enviado uma única vez por visita à página: sem isso, cada
  // alternância de aba geraria uma linha e inflaria o relatório.
  let exited = false;
  const onHide = () => {
    if (document.visibilityState !== "hidden" || exited) return;
    exited = true;
    trackFunnelBeacon({ step: "exit", props: { scroll: max, page } });
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onHide);
  onScroll();

  return () => {
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onHide);
  };
}
