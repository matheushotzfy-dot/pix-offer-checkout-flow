// Identidade do visitante para qualidade de correspondência (EMQ) do Meta CAPI.
//
// Problema que isto resolve: os eventos de topo de funil disparados no browser
// (PageView, ViewContent, AddToCart) só levavam `fbp`, `fbc` e user agent. O
// Meta classifica esses eventos com match quality baixa porque não há nenhum
// parâmetro de cliente (email, telefone, nome, CEP...). Os eventos de fundo de
// funil (InitiateCheckout/Purchase) já são enviados pelo servidor com o cadastro
// completo — a lacuna era só no browser.
//
// Estratégia: no momento em que o cliente informa os dados (checkout), guardamos
// uma cópia local e, a partir daí, TODO evento client-side envia os mesmos
// parâmetros. Nada é enviado em texto puro para o Meta: a edge function
// `meta-capi` faz o SHA-256 de cada campo antes do POST.
//
// Privacidade: os dados ficam apenas no dispositivo do próprio cliente (o mesmo
// navegador que os digitou), com validade de 90 dias, e são apagados no
// `clearIdentity()`. Nenhum campo novo é exposto a terceiros — são exatamente os
// mesmos que o backend já envia por pedido.

const STORAGE_KEY = "capi_identity_v1";
const TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Campos aceitos pelo `user_data` da edge function `meta-capi`. */
export interface CapiIdentity {
  email?: string;
  phone?: string;
  cpf?: string;
  first_name?: string;
  last_name?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  /** id estável do cliente (hashado no servidor) para casar sessões diferentes. */
  external_id?: string;
}

interface StoredIdentity extends CapiIdentity {
  saved_at: number;
}

const digits = (v?: string | null): string | undefined => {
  if (!v) return undefined;
  const d = v.replace(/\D/g, "");
  return d || undefined;
};

const clean = (v?: string | null): string | undefined => {
  if (!v) return undefined;
  const t = v.trim();
  return t || undefined;
};

/** Divide "Maria Aparecida Souza" em first/last name (formato esperado pelo Meta). */
export function splitName(fullName?: string | null): { first_name?: string; last_name?: string } {
  const parts = clean(fullName)?.split(/\s+/) ?? [];
  if (parts.length === 0) return {};
  if (parts.length === 1) return { first_name: parts[0].toLowerCase() };
  return {
    first_name: parts[0].toLowerCase(),
    last_name: parts.slice(1).join(" ").toLowerCase(),
  };
}

function readRaw(): StoredIdentity | null {
  if (typeof window === "undefined") return null;
  for (const storageKey of ["localStorage", "sessionStorage"] as const) {
    try {
      const store = window[storageKey];
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredIdentity;
      if (!parsed || typeof parsed.saved_at !== "number") continue;
      if (Date.now() - parsed.saved_at > TTL_MS) {
        try { store.removeItem(STORAGE_KEY); } catch { /* storage bloqueado */ }
        continue;
      }
      return parsed;
    } catch {
      // JSON corrompido ou storage bloqueado (modo privado / webview): ignora.
    }
  }
  return null;
}

/**
 * Grava/mescla a identidade conhecida. Campos vazios nunca sobrescrevem um valor
 * já conhecido — assim um evento parcial (só email) não apaga o CEP salvo antes.
 */
export function saveIdentity(input: {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  cpf?: string | null;
  city?: string | null;
  state?: string | null;
  cep?: string | null;
  external_id?: string | null;
}): void {
  if (typeof window === "undefined") return;

  const { first_name, last_name } = splitName(input.name);
  const next: StoredIdentity = {
    ...(readRaw() ?? {}),
    saved_at: Date.now(),
  };

  const assign = <K extends keyof CapiIdentity>(key: K, value: CapiIdentity[K]) => {
    if (value) next[key] = value;
  };

  assign("email", clean(input.email)?.toLowerCase());
  assign("phone", digits(input.phone));
  assign("cpf", digits(input.cpf));
  assign("first_name", first_name);
  assign("last_name", last_name);
  assign("city", clean(input.city)?.toLowerCase());
  assign("state", clean(input.state)?.toLowerCase());
  assign("zip", digits(input.cep));
  assign("external_id", clean(input.external_id));
  next.country = "br";

  const serialized = JSON.stringify(next);
  // Grava nos dois storages: em webviews o localStorage às vezes é limpo entre
  // navegações, e o sessionStorage salva a sessão atual (e vice-versa).
  for (const storageKey of ["localStorage", "sessionStorage"] as const) {
    try { window[storageKey].setItem(STORAGE_KEY, serialized); } catch { /* storage bloqueado */ }
  }
}

const VISITOR_KEY = "capi_visitor_id_v1";

function readVisitorCookie(): string | undefined {
  if (typeof document === "undefined") return undefined;
  try {
    const m = document.cookie.match(/(?:^|;\s*)capi_vid=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : undefined;
  } catch { return undefined; }
}

function writeVisitorCookie(id: string): void {
  try {
    document.cookie = `capi_vid=${encodeURIComponent(id)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  } catch { /* cookie bloqueado */ }
}

/**
 * `external_id` estável por navegador. É um dos parâmetros de maior peso na
 * match quality do Meta e cobre 100% dos visitantes (inclusive quem ainda não
 * preencheu nada). É um id aleatório nosso — não contém dado pessoal.
 *
 * Persistência em 3 camadas (cookie + localStorage + sessionStorage): em
 * webviews de Instagram/Facebook o localStorage costuma vir bloqueado ou é
 * limpo entre navegações — era por isso que o PageView chegava ao Meta com
 * external_id em apenas ~25% dos eventos. O cookie sobrevive nesses casos.
 */
export function getVisitorId(): string | undefined {
  if (typeof window === "undefined") return undefined;

  const fromCookie = readVisitorCookie();
  let id = fromCookie;

  if (!id) {
    for (const storageKey of ["localStorage", "sessionStorage"] as const) {
      try {
        const store = window[storageKey];
        const existing = store.getItem(VISITOR_KEY);
        if (existing) { id = existing; break; }
      } catch { /* storage bloqueado */ }
    }
  }

  if (!id) {
    id = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }

  // Re-propaga para todas as camadas (uma delas pode ter sido limpa).
  if (id !== fromCookie) writeVisitorCookie(id);
  for (const storageKey of ["localStorage", "sessionStorage"] as const) {
    try { window[storageKey].setItem(VISITOR_KEY, id); } catch { /* storage bloqueado */ }
  }

  return id;
}


/** Identidade conhecida deste navegador (sem o metadado `saved_at`). */
export function getIdentity(): CapiIdentity {
  const stored = readRaw();
  const visitorId = getVisitorId();
  if (!stored) return visitorId ? { external_id: visitorId, country: "br" } : {};
  const { saved_at: _savedAt, ...identity } = stored;
  return { ...identity, external_id: identity.external_id || visitorId };
}


export function clearIdentity(): void {
  if (typeof window === "undefined") return;
  for (const storageKey of ["localStorage", "sessionStorage"] as const) {
    try { window[storageKey].removeItem(STORAGE_KEY); } catch { /* storage bloqueado */ }
  }
}
