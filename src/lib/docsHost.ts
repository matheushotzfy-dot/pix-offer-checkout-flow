/** A documentação e a plataforma vivem no mesmo endereço deste projeto. */
export const DOCS_URL = "/docs";
export const PLATFORM_URL = "";

/** Mantido por compatibilidade: não há subdomínio próprio de documentação. */
export function isDocsHost(): boolean {
  return false;
}
