/** Endereços públicos da plataforma. Nunca coloque chaves de loja nestas constantes. */
const BACKEND = String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");

/** Endereço que recebe os pedidos enviados pelo checkout do vendedor. */
export const ENDPOINT = `${BACKEND}/functions/v1/track-ingest`;
/** Onde o cliente final acompanha o pedido. */
export const TRACKING_ORIGIN = typeof window === "undefined" ? "" : window.location.origin;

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
    const url = new URL(value);
    const expected = new URL(ENDPOINT);
    if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.username || url.password || url.hash) {
      throw new Error("Use a chave de API que você recebeu.");
    }
    key = url.searchParams.get("key")?.trim() ?? "";
  }
  if (!key || key.length > 200 || /[\s/?#]/.test(key)) throw new Error("Chave de API inválida. Confira a chave que você recebeu.");
  return webhookUrl(key);
}
