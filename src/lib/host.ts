/**
 * Roteamento por domínio: único lugar que decide o que cada endereço abre.
 *
 * - "panel": hostname começa com "painel." → "/" é o painel administrativo.
 * - "docs": hostname começa com "docs." → "/" é a documentação da API.
 * - "preview": localhost → comportamento de teste ("/" entra, /consumidor, /paineladmin).
 * - "consumer": qualquer outro domínio → "/" é a página do consumidor, sem login nem painel.
 *
 * O domínio só escolhe a tela. Quem protege o painel continua sendo o login
 * de administrador conferido no backend, em qualquer endereço.
 */
export type HostKind = "panel" | "docs" | "preview" | "consumer";

/** Prefixo do subdomínio do painel administrativo. */
export const PANEL_PREFIX = "painel.";
/** Prefixo do subdomínio da documentação. */
export const DOCS_PREFIX = "docs.";
/** Endereços de teste: mantêm as rotas como sempre foram. */
const PREVIEW_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"] as const;
const PREVIEW_SUFFIXES = [".localhost"] as const;

const currentHostname = (): string => (typeof window === "undefined" ? "localhost" : window.location.hostname);

export function hostKind(hostname: string = currentHostname()): HostKind {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith(PANEL_PREFIX)) return "panel";
  if (host.startsWith(DOCS_PREFIX)) return "docs";
  if (!host || PREVIEW_HOSTS.some((name) => name === host) || PREVIEW_SUFFIXES.some((suffix) => host.endsWith(suffix))) return "preview";
  return "consumer";
}

/** Onde fica a página do consumidor neste endereço. */
export const consumerHomePath = (kind: HostKind = hostKind()): string => (kind === "consumer" ? "/" : "/consumidor");

/** Onde fica o painel administrativo neste endereço. */
export const adminPath = (kind: HostKind = hostKind()): string => (kind === "panel" ? "/" : "/paineladmin");

/** Endereços de produção: o site roda na VPS própria. */
export const PUBLIC_SITE_URL = "https://conxrastreiosbrasil.com";
export const ADMIN_URL = "https://painel.conxrastreiosbrasil.com";
export const DOCS_SITE_URL = "https://docs.conxrastreiosbrasil.com";
/** Proxy na VPS que repassa para o backend: `${PUBLIC_API_URL}/functions/v1/<função>`. */
export const PUBLIC_API_URL = "https://api.conxrastreiosbrasil.com";

const trimSlash = (value: string): string => value.replace(/\/+$/, "");
const isPreview = (hostname?: string): boolean => hostKind(hostname) === "preview";
/** Endereço direto do backend: usado nos testes e aceito de quem integrou antes do domínio próprio. */
export const LEGACY_API_URL = trimSlash(String(import.meta.env.VITE_SUPABASE_URL ?? ""));

/** Site do consumidor: em teste é o próprio endereço aberto; em produção, sempre o domínio principal (nunca o do painel). */
export function siteOrigin(hostname?: string): string {
  return isPreview(hostname) && typeof window !== "undefined" ? window.location.origin : PUBLIC_SITE_URL;
}

/** Painel administrativo: em teste é o próprio endereço aberto. */
export function adminOrigin(hostname?: string): string {
  return isPreview(hostname) && typeof window !== "undefined" ? window.location.origin : ADMIN_URL;
}

/** Endereço público da API mostrado em documentação e links de integração. */
export function apiOrigin(hostname?: string): string {
  return isPreview(hostname) && LEGACY_API_URL ? LEGACY_API_URL : PUBLIC_API_URL;
}

/**
 * Link "Área da equipe". No domínio do consumidor o login não existe, então o
 * link sai para o painel; nos demais é a entrada local.
 */
export function teamAreaHref(hostname: string = currentHostname()): { href: string; external: boolean } {
  if (hostKind(hostname) !== "consumer") return { href: "/", external: false };
  return { href: `${ADMIN_URL}/`, external: true };
}
