/**
 * The umbrella store went offline on 2026-12-16: this project is now the
 * tracking platform, and seller orders arrive only through `track-ingest`.
 * The store's public checkout and payment-gateway callbacks stay in the code,
 * but answer 410 so no outside caller can create orders, mark them paid or
 * trigger customer mail. Create the STORE_CHECKOUT_OPEN secret to bring the store back (the preserved-code tests set it).
 */
declare const Deno: { env: { get(name: string): string | undefined } };

export function legacyStoreClosed(): Response | null {
  if (Deno.env.get("STORE_CHECKOUT_OPEN")) return null;
  return new Response(JSON.stringify({ error: "endpoint disabled" }), {
    status: 410,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

/** Hides the middle of an e-mail address before it reaches the server logs. */
export function maskEmail(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  const at = text.indexOf("@");
  if (at < 1) return "***";
  return `${text[0]}***${text.slice(at)}`;
}
