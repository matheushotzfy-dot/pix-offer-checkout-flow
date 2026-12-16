/** Retenta apenas falhas temporárias, mantendo orderId e datas do mesmo envio. */
export async function postUtmify(
  token: string,
  payload: { orderId: string; status: string } & Record<string, unknown>,
  request: typeof fetch = fetch,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Response> {
  if (!token.trim()) throw new Error("UTMIFY_API_TOKEN not configured");
  const body = JSON.stringify(payload);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await request("https://api.utmify.com.br/api-credentials/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-token": token },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      console.log("UTMify HTTP", { order_id: payload.orderId, status: payload.status, attempt, http_status: response.status });
      if (attempt === 3 || (response.status !== 429 && response.status < 500)) return response;
      await response.text();
    } catch {
      console.error("UTMify network failure", { order_id: payload.orderId, status: payload.status, attempt });
      if (attempt === 3) throw new Error("UTMify unavailable after three attempts");
    }
    await pause(250 * attempt);
  }
  throw new Error("UTMify unavailable");
}