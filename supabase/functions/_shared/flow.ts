// Flow (Payflows) helpers shared by generate-pix, flow-webhook and flow-test.
// Docs: https://app.payflows-oficial.online/docs — headers x-public-key + x-secret-key; valores em reais.
export const FLOW_BASE = "https://api.payflows-oficial.online";
export const FLOW_KEYS = ["FLOW_PUBLIC_KEY", "FLOW_SECRET_KEY"] as const;

export interface FlowKeys { publicKey: string; secretKey: string }

// deno-lint-ignore no-explicit-any
type AnyClient = any;
// Read through globalThis so the site's typecheck (which imports flowStatus in tests) needs no Deno types.
const env = (k: string): string =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(k) || "";

/** Reads the keys from `configurations` first (painel), then from env secrets. */
export async function loadFlowKeys(supabase: AnyClient): Promise<FlowKeys | null> {
  const { data: rows } = await supabase.from("configurations").select("key,value").in("key", [...FLOW_KEYS]);
  const cfg: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) cfg[r.key] = (r.value || "").trim();
  const publicKey = cfg.FLOW_PUBLIC_KEY || env("FLOW_PUBLIC_KEY");
  const secretKey = cfg.FLOW_SECRET_KEY || env("FLOW_SECRET_KEY");
  return publicKey && secretKey ? { publicKey, secretKey } : null;
}

export function flowHeaders(keys: FlowKeys): Record<string, string> {
  return { "x-public-key": keys.publicKey, "x-secret-key": keys.secretKey, "Content-Type": "application/json", Accept: "application/json" };
}

/** Maps a Flow transaction status to the generic status understood by veopag-webhook. */
export function flowStatus(s: string | null | undefined): "COMPLETED" | "REFUNDED" | "FAILED" | "PENDING" {
  const st = String(s || "").toUpperCase();
  if (st === "COMPLETED") return "COMPLETED";
  if (st === "REFUNDED" || st === "CHARGED_BACK") return "REFUNDED";
  if (st === "FAILED") return "FAILED";
  return "PENDING";
}

/** Authoritative read of one transaction, by Flow id or by our identifier (order id). */
export async function fetchFlowTransaction(
  keys: FlowKeys, by: { id?: string; externalId?: string }, signal?: AbortSignal,
// deno-lint-ignore no-explicit-any
): Promise<{ ok: boolean; status: number; data: any; text: string }> {
  const qs = by.id ? `id=${encodeURIComponent(by.id)}` : `externalId=${encodeURIComponent(by.externalId || "")}`;
  const res = await fetch(`${FLOW_BASE}/v1/transactions?${qs}`, { headers: flowHeaders(keys), signal });
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let data: any = null;
  try { const j = JSON.parse(text); data = j?.data ?? null; } catch { /* ignore */ }
  return { ok: res.ok && !!data?.id, status: res.status, data, text };
}
