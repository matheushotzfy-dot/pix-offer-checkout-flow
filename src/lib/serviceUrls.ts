import { apiOrigin, LEGACY_API_URL, PUBLIC_API_URL, siteOrigin } from "./host";

/** Endereços públicos da plataforma. Nunca coloque chaves de loja nestas constantes. */
const INGEST_PATH = "/functions/v1/track-ingest";

/** Endereço que recebe os pedidos enviados pelo checkout do vendedor. */
export const ENDPOINT = `${apiOrigin()}${INGEST_PATH}`;
/** Onde o cliente final acompanha o pedido: em produção, sempre o domínio principal, nunca o do painel. */
export const TRACKING_ORIGIN = siteOrigin();

/** Endereços aceitos num link colado: o atual, o domínio próprio e o antigo, para quem já integrou. */
const PROJECT_ID = String(import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "").trim();
/** Endereço direto do backend, mesmo quando a build da VPS aponta VITE_SUPABASE_URL para o proxy. */
const DIRECT_BACKEND_URL = /^[a-z0-9]+$/.test(PROJECT_ID) ? `https://${PROJECT_ID}.supabase.co` : "";
const ACCEPTED_ORIGINS: readonly string[] = [ENDPOINT, PUBLIC_API_URL, LEGACY_API_URL, DIRECT_BACKEND_URL].flatMap((value) => {
  try { return [new URL(value).origin]; } catch { return []; }
});

export function webhookUrl(key: string): string {
  const url = new URL(ENDPOINT);
  url.searchParams.set("key", key.trim());
  return url.toString();
}

/** Aceita um link copiado do painel, sem nunca enviar a chave para outro endereço. */
export function resolveWebhookInput(input: string): string {
  const value = input.trim();
  if (!value) throw new Error("Cole sua chave de API.");
  let key = value;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try { url = new URL(value); } catch { throw new Error("Use a chave de API que você recebeu."); }
    if (!ACCEPTED_ORIGINS.includes(url.origin) || url.pathname !== INGEST_PATH || url.username || url.password || url.hash) {
      throw new Error("Use a chave de API que você recebeu.");
    }
    key = url.searchParams.get("key")?.trim() ?? "";
  }
  if (!key || key.length > 200 || /[\s/?#]/.test(key)) throw new Error("Chave de API inválida. Confira a chave que você recebeu.");
  return webhookUrl(key);
}
