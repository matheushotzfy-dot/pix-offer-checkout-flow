// Cliente VeoPag (PIX). Credenciais só no servidor (VEOPAG_CLIENT_ID / VEOPAG_CLIENT_SECRET).
// O token JWT dura 1h; guardamos por 50 min na instância para não logar a cada chamada.
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { veopagConfirmsDeposit, type VeoDeposit } from "./veopag-verify.ts";
export { veopagConfirmsDeposit };

// Mesmo endereço usado pela geração de PIX deste projeto.
export const VEOPAG_BASE = "https://api.veopag.com";
let cached: { token: string; exp: number } | null = null;

/** Painel (tabela configurations) antes dos segredos, como as demais integrações. */
async function credentials(): Promise<{ client_id: string; client_secret: string }> {
  const env = { client_id: (Deno.env.get("VEOPAG_CLIENT_ID") ?? "").trim(), client_secret: (Deno.env.get("VEOPAG_CLIENT_SECRET") ?? "").trim() };
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await db.from("configurations").select("key, value").in("key", ["VEOPAG_CLIENT_ID", "VEOPAG_CLIENT_SECRET"]);
    const cfg = Object.fromEntries((data ?? []).map((r: { key: string; value: string }) => [r.key, (r.value ?? "").trim()]));
    return { client_id: cfg.VEOPAG_CLIENT_ID || env.client_id, client_secret: cfg.VEOPAG_CLIENT_SECRET || env.client_secret };
  } catch {
    return env;
  }
}

async function login(force = false): Promise<string> {
  if (!force && cached && cached.exp > Date.now()) return cached.token;
  const { client_id, client_secret } = await credentials();
  if (!client_id || !client_secret) throw new Error("veopag credentials missing");
  const r = await fetch(`${VEOPAG_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id, client_secret }),
    signal: AbortSignal.timeout(15_000),
  });
  const d = await r.json().catch(() => null) as { token?: string } | null;
  if (!r.ok || !d?.token) throw new Error(`veopag login failed ${r.status}`);
  cached = { token: d.token, exp: Date.now() + 50 * 60_000 };
  return d.token;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  for (const force of [false, true]) {
    const token = await login(force);
    const r = await fetch(`${VEOPAG_BASE}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (r.status !== 401 || force) return r;
    cached = null; // token expirado: tenta uma vez com novo login
  }
  throw new Error("unreachable");
}

export interface CreatedDeposit { transactionId: string; qrcode: string }

export async function createPixDeposit(input: {
  amountCents: number; externalId: string; callbackUrl: string;
  payer: { name: string; email: string; document: string };
}): Promise<CreatedDeposit> {
  const r = await call("/api/payments/deposit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: input.amountCents / 100,
      paymentMethod: "pix",
      currency: "BRL",
      external_id: input.externalId,
      clientCallbackUrl: input.callbackUrl,
      payer: input.payer,
    }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`veopag deposit ${r.status}: ${text.slice(0, 300)}`);
  // deno-lint-ignore no-explicit-any
  const d: any = JSON.parse(text);
  const q = d?.qrCodeResponse ?? d ?? {};
  const qrcode = q.qrcode || q.paymentCode;
  if (typeof q.transactionId !== "string" || typeof qrcode !== "string") throw new Error("veopag deposit missing fields");
  return { transactionId: q.transactionId, qrcode };
}

/** Consulta a cobrança pelo nosso ID (external_id). null = não encontrada. */
export async function getDepositByExternalId(externalId: string): Promise<VeoDeposit | null> {
  const r = await call(`/api/transactions/deposit?external_id=${encodeURIComponent(externalId)}`);
  if (!r.ok) throw new Error(`veopag lookup ${r.status}`);
  const d = await r.json().catch(() => null) as { deposit?: VeoDeposit | null } | null;
  return d?.deposit ?? null;
}
