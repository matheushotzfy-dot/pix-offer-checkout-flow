const encoder = new TextEncoder();
async function key(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(`refund-request-v1:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function makeRefundProof(id: string, secret: string): Promise<string> {
  const payload = `${id}:${Date.now() + 30 * 60 * 1000}`;
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), encoder.encode(payload)));
  return `${payload}:${Array.from(signature, n => n.toString(16).padStart(2, "0")).join("")}`;
}
export async function checkRefundProof(proof: string, id: string, secret: string): Promise<boolean> {
  const [orderId, expiry, signature] = proof.split(":");
  if (orderId !== id || !/^\d{13}$/.test(expiry ?? "") || Number(expiry) < Date.now() || !/^[a-f0-9]{64}$/.test(signature ?? "")) return false;
  const bytes = Uint8Array.from(signature.match(/.{2}/g) ?? [], pair => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", await key(secret), bytes, encoder.encode(`${orderId}:${expiry}`));
}