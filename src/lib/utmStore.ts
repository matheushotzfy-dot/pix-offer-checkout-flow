/**
 * Persistência de UTMs do funil.
 *
 * Histórico do problema: as UTMs viviam apenas em `sessionStorage`. Como a
 * navegação home -> /checkout descarta a query string, o `sessionStorage` era a
 * única fonte de verdade — e ele é bloqueado/trocado de contexto no in-app
 * browser do Instagram/Facebook (iOS com "Impedir rastreamento entre sites",
 * modo privado, "abrir no navegador"). Resultado: ~23% das vendas pagas
 * chegavam sem atribuição e apareciam como "direto" na UTMify.
 *
 * Solução: gravar em 3 camadas redundantes (cookie de 90 dias, localStorage e
 * sessionStorage) e ler em cascata, com a URL atual tendo sempre prioridade.
 * Cookie funciona nos webviews onde o storage falha (é o mesmo mecanismo que
 * sustenta `_fbp`/`_fbc`, que estão presentes justamente nesses pedidos).
 */

const UTM_KEY = "checkout:utms";
const UTM_COOKIE = "lz_utms";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 dias

export interface UtmParams {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_term?: string | null;
  utm_content?: string | null;
  src?: string | null;
  sck?: string | null;
}

export const UTM_KEYS: (keyof UtmParams)[] = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "src",
  "sck",
];

/** Valores de macro que a plataforma de anúncios deveria ter substituído. */
const INVALID_UTM_VALUE = /\{\{[^}]+\}\}|%7b%7b|\b(?:undefined|null)\b/i;

function sanitizeValue(value: unknown): string | null {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || INVALID_UTM_VALUE.test(normalized)) return null;
  return normalized.slice(0, 500);
}

export function sanitizeUtms(input: UtmParams): UtmParams {
  const clean: UtmParams = {};
  for (const key of UTM_KEYS) clean[key] = sanitizeValue(input[key]);
  return clean;
}

function readCookie(name: string): string | null {
  try {
    const match = document.cookie.match(
      new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"),
    );
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string): void {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
  } catch {
    /* webview sem cookies */
  }
}

function parse(raw: string | null): UtmParams | null {
  if (!raw) return null;
  try {
    const parsed = sanitizeUtms(JSON.parse(raw) as UtmParams);
    if (!parsed || typeof parsed !== "object") return null;
    // Só vale se tiver pelo menos um campo preenchido.
    return UTM_KEYS.some((k) => parsed[k]) ? parsed : null;
  } catch {
    return null;
  }
}

function persist(utms: UtmParams): void {
  const raw = JSON.stringify(utms);
  writeCookie(UTM_COOKIE, raw);
  try { localStorage.setItem(UTM_KEY, raw); } catch { /* storage indisponível */ }
  try { sessionStorage.setItem(UTM_KEY, raw); } catch { /* storage indisponível */ }
}

/** Extrai UTMs de uma query string (retorna null se não houver nenhuma). */
function fromSearch(search: string): UtmParams | null {
  try {
    const params = new URLSearchParams(search);
    if (!UTM_KEYS.some((k) => params.get(k))) return null;
    const utms: UtmParams = {};
    for (const k of UTM_KEYS) utms[k] = params.get(k) || null;
    const clean = sanitizeUtms(utms);
    return UTM_KEYS.some((k) => clean[k]) ? clean : null;
  } catch {
    return null;
  }
}

/**
 * Chamar no boot do app: captura as UTMs da URL, se existirem, e replica nas
 * 3 camadas. Sem UTMs na URL, mantém o que já estava salvo (e reescreve o
 * cookie para renovar o prazo).
 */
export function captureUtms(): void {
  try {
    const fromUrl = fromSearch(window.location.search);
    if (fromUrl) {
      // Uma macro não expandida nunca apaga uma atribuição válida anterior.
      const stored =
        parse(readCookie(UTM_COOKIE)) ??
        parse((() => { try { return localStorage.getItem(UTM_KEY); } catch { return null; } })()) ??
        parse((() => { try { return sessionStorage.getItem(UTM_KEY); } catch { return null; } })()) ??
        {};
      persist(sanitizeUtms({ ...stored, ...Object.fromEntries(
        Object.entries(fromUrl).filter(([, value]) => Boolean(value)),
      ) }));
      return;
    }
    const existing = readUtms();
    if (UTM_KEYS.some((k) => existing[k])) persist(existing);
  } catch {
    /* SSR / iframe guard */
  }
}

/** Leitura em cascata: URL atual -> cookie -> localStorage -> sessionStorage. */
export function readUtms(): UtmParams {
  const stored = (
    parse(readCookie(UTM_COOKIE)) ??
    parse((() => { try { return localStorage.getItem(UTM_KEY); } catch { return null; } })()) ??
    parse((() => { try { return sessionStorage.getItem(UTM_KEY); } catch { return null; } })()) ??
    {}
  );
  try {
    const fromUrl = fromSearch(window.location.search);
    if (fromUrl) {
      // URLs parciais e macros inválidas não apagam campos já capturados.
      const merged = sanitizeUtms({ ...stored, ...Object.fromEntries(
        Object.entries(fromUrl).filter(([, value]) => Boolean(value)),
      ) });
      persist(merged);
      return merged;
    }
  } catch { /* noop */ }

  return stored;
}

/**
 * Query string com as UTMs salvas, para repassar na navegação interna
 * (camada extra: mesmo sem cookie e sem storage, a URL carrega a atribuição).
 * Retorna "" quando não há nada para repassar.
 */
export function utmQueryString(): string {
  const utms = readUtms();
  const params = new URLSearchParams();
  for (const k of UTM_KEYS) {
    const v = utms[k];
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
