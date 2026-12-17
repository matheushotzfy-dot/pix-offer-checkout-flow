import { hostKind, PUBLIC_SITE_URL } from "./host";

/** Documentação no subdomínio próprio em produção; em localhost fica em /docs. */
export const DOCS_ORIGIN = "https://docs.conxrastreiosbrasil.com";
const preview = (): boolean => hostKind() === "preview";

export const DOCS_URL: string = preview() ? "/docs" : `${DOCS_ORIGIN}/`;
/** Site do consumidor (links "Rastrear um pedido" e "Página inicial" da documentação). */
export const PLATFORM_URL: string = preview() ? "" : PUBLIC_SITE_URL;

export function isDocsHost(): boolean {
  return hostKind() === "docs";
}
