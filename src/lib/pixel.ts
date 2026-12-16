// Rastreamento Meta híbrido: cada evento sai DUAS vezes — uma pelo Pixel do
// navegador (fbq) e outra pela Conversions API (edge function `meta-capi`) —
// sempre com o MESMO `event_id`/`eventID`. É exatamente o par que o Meta usa
// para deduplicar: ele conta o evento uma única vez e fica com a versão de
// melhor qualidade. O Pixel gera `_fbp`/`_fbc` reais (atribuição) e a CAPI
// garante entrega mesmo com bloqueador de anúncios ou aba fechada.
//
// Purchase e AddPaymentInfo NASCEM no backend (webhook do gateway / geração
// do PIX), quando o pedido é de fato real. O navegador apenas ESPELHA esses
// eventos com o mesmo `event_id` (dedupe do Meta) — nunca cria venda nova.
import { getIdentity } from "@/lib/identity";
import { isTestMode } from "@/lib/testMode";

type FbqFn = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...args: unknown[]) => void };

declare global {
  interface Window {
    __CAPI_SENT__?: Record<string, boolean>;
    __PIXEL_READY__?: Promise<string | null>;
    __CAPI_FLUSHING__?: boolean;
    fbq?: FbqFn;
    _fbq?: FbqFn;
  }
}

/** Eventos padrão que o Pixel do navegador pode espelhar. */
const BROWSER_MIRRORED = new Set([
  "PageView",
  "ViewContent",
  "AddToCart",
  "AddPaymentInfo",
  "InitiateCheckout",
  "Purchase",
  "Lead",
  "Search",
  "Contact",
]);

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
const CAPI_URL = `${SUPABASE_URL}/functions/v1/meta-capi`;

const QUEUE_KEY = "__capi_queue_v1__";
const SENT_KEY = "__capi_sent_v1__";
const QUEUE_MAX = 40;
/** Eventos com mais de 6h não têm mais valor de atribuição para o Meta. */
const QUEUE_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Pixel da loja (Vivenpro). IDs de pixel são públicos (aparecem no código de qualquer
 * site), então ficam fixos aqui: o navegador inicia na hora, sem esperar o
 * backend, e nunca reaproveita um pixel antigo guardado em cache.
 * A CAPI usa o mesmo ID, salvo em `configurations.META_PIXEL_ID`.
 */
export const META_PIXEL_ID: string = "2197219391171741";

/** Chaves de cache de pixels de lojas anteriores — apagadas no primeiro acesso. */
const LEGACY_PIXEL_CACHE_KEYS = ["__meta_pixel_id__", "__meta_pixel_id_v1__", "__meta_pixel_id_v2__"];

/** Injeta o snippet oficial do fbq e inicializa com o pixel da loja. */
export function initMetaPixel(): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.__PIXEL_READY__) return window.__PIXEL_READY__;

  window.__PIXEL_READY__ = (async () => {
    try {
      try {
        for (const key of LEGACY_PIXEL_CACHE_KEYS) localStorage.removeItem(key);
      } catch {
        /* storage bloqueado (aba anônima/webview): segue sem limpar */
      }
      const pixelId = META_PIXEL_ID.trim();
      if (!pixelId) return null; // sem pixel configurado: nada é carregado


      // Snippet oficial do Meta (stub + carregamento assíncrono do fbevents.js).
      if (!window.fbq) {
        const n: FbqFn = function (...args: unknown[]) {
          n.callMethod ? n.callMethod.apply(n, args) : (n.queue as unknown[]).push(args);
        } as FbqFn;
        n.queue = [];
        n.loaded = true;
        n.version = "2.0";
        n.push = n;
        window.fbq = n;
        window._fbq = n;
        const script = document.createElement("script");
        script.async = true;
        script.src = "https://connect.facebook.net/en_US/fbevents.js";
        document.head.appendChild(script);
      }
      // `autoConfig` off evita PageViews automáticos duplicados: só disparamos
      // o que passa por `capiTrack`, sempre com eventID compartilhado.
      window.fbq?.("set", "autoConfig", false, pixelId);
      // Passar os dados já conhecidos do cliente ao `init` faz o Pixel do
      // navegador enviar Advanced Matching em TODOS os eventos, o que eleva
      // a qualidade de correspondência do lado do browser (não só da CAPI).
      const am = advancedMatching();
      window.fbq?.("init", pixelId, am, { agent: "lovable" });
      return pixelId;
    } catch {
      return null;
    }
  })();

  return window.__PIXEL_READY__;
}

/** Advanced Matching do Pixel do navegador (o próprio fbq faz o hash). */
function advancedMatching(): Record<string, string> {
  const i = getIdentity();
  const out: Record<string, string> = {};
  if (i.email) out.em = i.email;
  if (i.phone) out.ph = i.phone;
  if (i.first_name) out.fn = i.first_name;
  if (i.last_name) out.ln = i.last_name;
  if (i.city) out.ct = i.city;
  if (i.state) out.st = i.state;
  if (i.zip) out.zp = i.zip;
  if (i.external_id) out.external_id = i.external_id;
  out.country = "br";
  return out;
}

/** Espelha o evento no Pixel do navegador com o mesmo eventID da CAPI. */
async function fbqMirror(eventName: string, customData: Record<string, unknown> | undefined, eventId: string) {
  if (!BROWSER_MIRRORED.has(eventName)) return;
  const pixelId = await initMetaPixel();
  if (!pixelId || !window.fbq) return;
  try {
    // Sem re-init: chamar `init` de novo com o mesmo pixel gera o erro
    // "Duplicate Pixel ID" no fbevents. Os dados digitados depois do init
    // seguem para o Meta pela CAPI (mesmo event_id), que tem o matching completo.
    window.fbq("track", eventName, customData ?? {}, { eventID: eventId });
  } catch (e) {
    console.error("fbq mirror failed", eventName, e);
  }
}

/** Sufixo estável por sessão: mesmos eventos não duplicam em re-render/refresh. */
export function sessionEventSuffix(): string {
  try {
    let sid = sessionStorage.getItem("__capi_sid__");
    if (!sid) {
      sid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem("__capi_sid__", sid);
    }
    return sid;
  } catch {
    return `${Date.now().toString(36)}`;
  }
}

/**
 * ID de PageView estável por (sessão + rota + nº da visita).
 * A 1ª visualização da rota reaproveita o id que o script inline do index.html
 * já usou (dedupe entre o PageView antecipado e o do React); revisitas na mesma
 * sessão recebem um id novo, então navegação repetida continua sendo contada.
 */
export function nextPageViewId(href: string): string {
  let sid = "";
  const rand = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  let route = "";
  try {
    route = btoa(unescape(encodeURIComponent(href))).slice(0, 16);
  } catch {
    route = String(Math.abs(href.length));
  }
  try {
    sid = sessionStorage.getItem("__capi_sid__") || "";
    if (!sid) {
      sid = rand();
      sessionStorage.setItem("__capi_sid__", sid);
    }
    const key = `__capi_pv_${route}`;
    const seen = Number(sessionStorage.getItem(key) || "0");
    const n = seen > 0 ? seen : 1;
    // Marca a próxima visita: a 1ª (n=1) é compartilhada com o script inline.
    sessionStorage.setItem(key, String(n + 1));
    return n === 1 ? `pv_${sid}_${route}` : `pv_${sid}_${route}_${n}`;
  } catch {
    return `pv_${rand()}_${route}`;
  }
}

/** Persistência tripla (cookie + local + session): webviews limpam cookies. */
function persist(key: string, value: string) {
  try {
    document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=${60 * 60 * 24 * 90}; SameSite=Lax`;
  } catch { /* cookie bloqueado */ }
  for (const store of [localStorage, sessionStorage]) {
    try { store.setItem(`__fb_${key}`, value); } catch { /* storage bloqueado */ }
  }
}

function readPersisted(key: string): string | undefined {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${key}=([^;]+)`));
    if (m) return decodeURIComponent(m[1]);
  } catch { /* ignore */ }
  for (const store of [localStorage, sessionStorage]) {
    try {
      const v = store.getItem(`__fb_${key}`);
      if (v) return v;
    } catch { /* storage bloqueado */ }
  }
  return undefined;
}

/**
 * Lê `_fbp`/`_fbc`. Quando a URL traz `fbclid`, cria o `_fbc` no formato oficial
 * `fb.1.<timestamp do clique>.<fbclid>` — o timestamp precisa ser o momento em
 * que o clique chegou ao site, senão o Meta descarta a atribuição.
 * Tudo é regravado nas três camadas para sobreviver ao webview do Instagram.
 */
export function getFbCookies(): { fbp?: string; fbc?: string } {
  if (typeof document === "undefined") return {};
  const out: { fbp?: string; fbc?: string } = {
    fbp: readPersisted("_fbp"),
    fbc: readPersisted("_fbc"),
  };

  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    const fbclid = url.searchParams.get("fbclid");
    if (fbclid) {
      // Um clique novo sempre substitui o `_fbc` antigo: é a atribuição vigente.
      const previous = out.fbc;
      const sameClick = previous?.endsWith(`.${fbclid}`);
      if (!sameClick) out.fbc = `fb.1.${Date.now()}.${fbclid}`;
      else out.fbc = previous;
    }
    if (out.fbc) persist("_fbc", out.fbc);

    // Bootstrap do `_fbp` quando o fbevents ainda não criou (ou foi bloqueado).
    if (!out.fbp) out.fbp = `fb.1.${Date.now()}.${Math.floor(Math.random() * 1e10)}`;
    persist("_fbp", out.fbp);
  }
  return out;
}

interface CapiOptions {
  eventId?: string;
  /** Extra identity fields (email/phone/cpf/etc.) to improve match quality */
  userData?: Record<string, unknown>;
  orderId?: string;
  /** Não espelhar no Pixel do navegador (evento puramente server-side). */
  noMirror?: boolean;
}

interface QueuedEvent {
  at: number;
  tries: number;
  body: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Dedupe persistente (sobrevive a refresh/rehidratação do React)      */
/* ------------------------------------------------------------------ */

function alreadySent(eventId: string): boolean {
  window.__CAPI_SENT__ = window.__CAPI_SENT__ || {};
  if (window.__CAPI_SENT__[eventId]) return true;
  try {
    const raw = sessionStorage.getItem(SENT_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (list.includes(eventId)) {
      window.__CAPI_SENT__[eventId] = true;
      return true;
    }
    list.push(eventId);
    // Mantém a lista curta: só os últimos 120 ids importam.
    sessionStorage.setItem(SENT_KEY, JSON.stringify(list.slice(-120)));
  } catch { /* storage bloqueado: dedupe só em memória */ }
  window.__CAPI_SENT__[eventId] = true;
  return false;
}

/* ------------------------------------------------------------------ */
/* Fila de reenvio: nenhum evento se perde em 4G ruim / aba fechada    */
/* ------------------------------------------------------------------ */

function readQueue(): QueuedEvent[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as QueuedEvent[];
    return Array.isArray(list) ? list.filter((e) => Date.now() - e.at < QUEUE_TTL_MS) : [];
  } catch {
    return [];
  }
}

function writeQueue(list: QueuedEvent[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-QUEUE_MAX)));
  } catch { /* storage bloqueado */ }
}

function enqueue(body: Record<string, unknown>, tries: number) {
  const list = readQueue();
  const eventId = body.event_id as string;
  if (list.some((e) => e.body.event_id === eventId)) return;
  list.push({ at: Date.now(), tries, body });
  writeQueue(list);
}

async function postCapi(body: Record<string, unknown>, keepalive = false): Promise<boolean> {
  try {
    const res = await fetch(CAPI_URL, {
      method: "POST",
      keepalive,
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Reenvia o que ficou pendente. Chamado no load, ao voltar para a aba e no unload. */
export async function flushCapiQueue(keepalive = false): Promise<void> {
  if (typeof window === "undefined" || window.__CAPI_FLUSHING__) return;
  const pending = readQueue();
  if (pending.length === 0) return;
  window.__CAPI_FLUSHING__ = true;
  const remaining: QueuedEvent[] = [];
  try {
    for (const item of pending) {
      const ok = await postCapi(item.body, keepalive);
      if (!ok && item.tries < 5) remaining.push({ ...item, tries: item.tries + 1 });
    }
  } finally {
    writeQueue(remaining);
    window.__CAPI_FLUSHING__ = false;
  }
}

let listenersBound = false;
/** Liga os gatilhos de reenvio uma única vez por carregamento. */
export function bindCapiRecovery(): void {
  if (typeof window === "undefined" || listenersBound) return;
  listenersBound = true;
  void flushCapiQueue();
  window.addEventListener("online", () => void flushCapiQueue());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void flushCapiQueue();
  });
  // `pagehide` cobre o fechamento da aba e o bfcache do Safari/webviews.
  window.addEventListener("pagehide", () => void flushCapiQueue(true));
}

/** Send an event to Meta via the server-side CAPI edge function. */
export async function capiTrack(
  eventName: string,
  customData?: Record<string, unknown>,
  options?: CapiOptions,
): Promise<void> {
  if (typeof window === "undefined") return;
  const eventId = options?.eventId ?? `${eventName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (alreadySent(eventId)) return;

  // Espelho no Pixel do navegador com o mesmo eventID → o Meta deduplica.
  // Em modo teste o servidor descarta o evento (sem test_event_code), então o
  // navegador também não envia: evento só do navegador derruba a cobertura da CAPI.
  if (!options?.noMirror && !isTestMode()) void fbqMirror(eventName, customData, eventId);

  const { fbp, fbc } = getFbCookies();
  // Identidade já conhecida deste navegador (email/telefone/CPF/nome/CEP/cidade).
  // Elevar a match quality dos eventos de topo de funil depende disso: sem esses
  // parâmetros o Meta pontua PageView/ViewContent/AddToCart como "baixa".
  const identity = getIdentity();

  const body: Record<string, unknown> = {
    event_name: eventName,
    event_id: eventId,
    event_time: Math.floor(Date.now() / 1000),
    source: "client",
    action_source: "website",
    source_url: window.location.href,
    order_id: options?.orderId,
    test_event: isTestMode(),
    user_data: {
      ...identity,
      fbp,
      fbc,
      user_agent: navigator.userAgent,
      // Valores explícitos da chamada têm prioridade sobre o cache local.
      ...(options?.userData || {}),
    },
    custom_data: customData,
  };

  const ok = await postCapi(body);
  if (!ok) enqueue(body, 1);
}

/**
 * Espelha no Pixel do navegador um evento que NASCEU no servidor
 * (Purchase pelo webhook do gateway, InitiateCheckout pelo generate-pix).
 *
 * Usa exatamente o mesmo `event_id` do servidor: o Meta recebe os dois lados,
 * deduplica e conta uma vez só — mas agora com o sinal do navegador (cookies
 * `_fbp`/`_fbc` reais, browser fingerprint), o que melhora a atribuição.
 * NÃO chama a CAPI: quem já enviou foi o backend.
 */
export async function mirrorServerEvent(
  eventName: string,
  customData: Record<string, unknown> | undefined,
  eventId: string,
): Promise<void> {
  if (typeof window === "undefined" || !eventId) return;
  if (alreadySent(`mirror:${eventId}`)) return;
  if (isTestMode()) return;
  await fbqMirror(eventName, customData, eventId);
}
