/**
 * Roteamento por domínio: único lugar que decide o que cada endereço abre.
 *
 * - "panel": hostname começa com "painel." → "/" é o painel administrativo.
 * - "preview": Lovable e localhost → comportamento de teste ("/" entra, /consumidor, /paineladmin).
 * - "consumer": qualquer outro domínio → "/" é a página do consumidor, sem login nem painel.
 *
 * O domínio só escolhe a tela. Quem protege o painel continua sendo o login
 * de administrador conferido no backend, em qualquer endereço.
 */
export type HostKind = "panel" | "preview" | "consumer";

/** Prefixo do subdomínio do painel administrativo. */
export const PANEL_PREFIX = "painel.";
/** Endereços de teste: mantêm as rotas como sempre foram. */
const PREVIEW_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"] as const;
const PREVIEW_SUFFIXES = [".lovable.app", ".lovableproject.com", ".lovableproject-dev.com", ".gpt-eng.com", ".gptengineer.run", ".localhost"] as const;

const currentHostname = (): string => (typeof window === "undefined" ? "localhost" : window.location.hostname);

export function hostKind(hostname: string = currentHostname()): HostKind {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith(PANEL_PREFIX)) return "panel";
  if (!host || PREVIEW_HOSTS.some((name) => name === host) || PREVIEW_SUFFIXES.some((suffix) => host.endsWith(suffix))) return "preview";
  return "consumer";
}

/** Onde fica a página do consumidor neste endereço. */
export const consumerHomePath = (kind: HostKind = hostKind()): string => (kind === "consumer" ? "/" : "/consumidor");

/** Onde fica o painel administrativo neste endereço. */
export const adminPath = (kind: HostKind = hostKind()): string => (kind === "panel" ? "/" : "/paineladmin");

/**
 * Link "Área da equipe". No domínio do consumidor o login não existe, então o
 * link sai para o subdomínio do painel; nos demais é a entrada local.
 */
export function teamAreaHref(hostname: string = currentHostname()): { href: string; external: boolean } {
  if (hostKind(hostname) !== "consumer") return { href: "/", external: false };
  const bare = hostname.trim().toLowerCase().replace(/^www\./, "");
  return { href: `https://${PANEL_PREFIX}${bare}/`, external: true };
}
