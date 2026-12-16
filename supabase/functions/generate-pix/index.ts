// Edge function: generate-pix
// Dispatches PIX creation to the currently active gateway (Fruitfy, VeoPag, VenoPag or Hotzfy).
// Reads PAYMENT_GATEWAY from `configurations` table (set via /painel).
import { MANGOFY_BASE, mangofyHeaders } from "../_shared/mangofy.ts";
import { FLOW_BASE, fetchFlowTransaction, flowHeaders, loadFlowKeys } from "../_shared/flow.ts";
import { GATEWAY_PRODUCT_CODE } from "../_shared/gateway-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { logServerError } from "../_shared/log-error.ts";
import { sendWhatsAppAlert } from "../_shared/whatsapp-alert.ts";
import { dispatchPixEmail } from "../_shared/pix-email.ts";
import { buildFruitfyPayload } from "../_shared/fruitfy-payload.ts";
import { normalizeBrazilState } from "../_shared/brazil-state.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface Body { order_id: string; gateway?: string }

const FRUITFY_BASE = "https://api.fruitfy.io";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildQrFromCode(code: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=${encodeURIComponent(code)}`;
}

type SBClient = ReturnType<typeof createClient>;
function normalizeState(value: unknown) {
  return normalizeBrazilState(value) || "SP";
}

async function loadConfig(supabase: SBClient, keys: string[]): Promise<Record<string, string>> {
  const { data: rows } = await supabase
    .from("configurations")
    .select("key,value")
    .in("key", keys);
  const map: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) map[r.key] = r.value;
  for (const k of keys) map[k] = map[k] || Deno.env.get(k) || "";
  return map;
}

// Try multiple common shapes the gateway might return for the PIX code & order id.
function extractPixFruitfy(data: any): { pix_code: string | null; provider_order_id: string | null } {
  const root = data?.data ?? data ?? {};
  const order = root.order ?? root;
  const pix = root.pix ?? order.pix ?? root.pix_charge ?? {};

  const pix_code: string | null =
    root.pix_code || root.qrcode || root.qr_code || root.copy_paste || root.emv ||
    pix.qrcode || pix.qr_code || pix.code || pix.copy_paste || pix.copy_and_paste ||
    pix.payload || pix.emv || pix.brcode ||
    order.qrcode || order.qr_code || null;

  const provider_order_id: string | null =
    root.order_uuid || root.order_id || root.uuid || order.uuid || order.order_id || order.id || root.id || null;

  return { pix_code, provider_order_id };
}

// ============ Fruitfy path ============
async function createPixFruitfy(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["FRUITFY_API_TOKEN", "FRUITFY_STORE_ID", "FRUITFY_PRODUCT_ID"]);
  const token = cfg.FRUITFY_API_TOKEN;
  const storeId = cfg.FRUITFY_STORE_ID;
  const productId = cfg.FRUITFY_PRODUCT_ID;
  if (!token || !storeId || !productId) {
    return { error: "Credenciais Fruitfy ausentes — configure FRUITFY_API_TOKEN, FRUITFY_STORE_ID e FRUITFY_PRODUCT_ID no painel admin.", status: 500 };
  }

  const payload = buildFruitfyPayload(order, productId);

  const res = await fetch(`${FRUITFY_BASE}/api/pix/charge`, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      "Store-Id": storeId,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* keep text */ }

  if (!res.ok) {
    console.error("Fruitfy charge error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (Fruitfy)", details: data ?? text, status: 502 };
  }
  console.log("Fruitfy charge response", text.slice(0, 2000));

  const { pix_code, provider_order_id } = extractPixFruitfy(data);
  if (!pix_code) {
    return { error: "Resposta do provedor sem código PIX (Fruitfy)", details: data, status: 502 };
  }
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ VenoPag path ============
// Per the merchant's request, we send ONLY the payment amount + customer identity.
// No product name, no description, no item list — the gateway shouldn't know what is being sold.
async function createPixVenopag(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["VENOPAG_CLIENT_ID", "VENOPAG_CLIENT_SECRET"]);
  const clientId = cfg.VENOPAG_CLIENT_ID;
  const clientSecret = cfg.VENOPAG_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return { error: "Credenciais VenoPag ausentes — configure VENOPAG_CLIENT_ID e VENOPAG_CLIENT_SECRET no painel admin.", status: 500 };
  }

  const webhookUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/venopag-webhook`;
  // amount is in BRL (float), not cents
  const amount = Number((order.amount_cents / 100).toFixed(2));

  const payload = {
    amount,
    name: order.customer_name,
    document: (order.customer_cpf || "").replace(/\D/g, ""),
    email: order.customer_email,
    webhook_url: webhookUrl,
  };

  const res = await fetch("https://venopagments.com/api/cashin", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Client-Id": clientId,
      "X-Client-Secret": clientSecret,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* keep text */ }

  if (!res.ok) {
    console.error("VenoPag cashin error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (VenoPag)", details: data ?? text, status: 502 };
  }
  console.log("VenoPag cashin response", text.slice(0, 2000));

  const pix_code: string | null = data?.qr || data?.copyPaste || data?.code || data?.pix_code || null;
  const provider_order_id: string | null = data?.request_number || data?.transaction_id || data?.id || null;
  const qrImgB64 = data?.qr_img ? `data:image/png;base64,${data.qr_img}` : "";
  const pix_qr_image: string = data?.qr_url || qrImgB64 || (pix_code ? buildQrFromCode(pix_code) : "");

  if (!pix_code) {
    return { error: "Resposta do provedor sem código PIX (VenoPag)", details: data, status: 502 };
  }
  return { pix_code, provider_order_id, pix_qr_image };
}

// ============ VeoPag path ============
// Docs: https://veopag.readme.io/docs/depositos
// Auth: POST /api/auth/login -> Bearer JWT (1h). Deposit: POST /api/payments/deposit.
// Per merchant privacy requirement: no product/item info, only amount + payer identity.
async function createPixVeopag(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["VEOPAG_CLIENT_ID", "VEOPAG_CLIENT_SECRET"]);
  const clientId = cfg.VEOPAG_CLIENT_ID;
  const clientSecret = cfg.VEOPAG_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return { error: "Credenciais VeoPag ausentes — configure VEOPAG_CLIENT_ID e VEOPAG_CLIENT_SECRET no painel admin.", status: 500 };
  }

  // Login
  const loginRes = await fetch("https://api.veopag.com/api/auth/login", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret }),
  });
  const loginText = await loginRes.text();
  let loginData: any = null;
  try { loginData = JSON.parse(loginText); } catch { /* ignore */ }
  if (!loginRes.ok || !loginData?.token) {
    console.error("VeoPag login error", loginRes.status, loginText);
    return { error: "Falha ao autenticar no provedor (VeoPag)", details: loginData ?? loginText, status: 502 };
  }
  const token = loginData.token as string;

  const webhookUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/veopag-webhook`;
  const amount = Number((order.amount_cents / 100).toFixed(2));
  const payload = {
    amount,
    external_id: order.id,
    clientCallbackUrl: webhookUrl,
    payer: {
      name: order.customer_name,
      email: order.customer_email,
      document: (order.customer_cpf || "").replace(/\D/g, ""),
      phone: (order.customer_phone || "").replace(/\D/g, "") || undefined,
    },
    utm_source: order.utm_source || undefined,
    utm_medium: order.utm_medium || undefined,
    utm_campaign: order.utm_campaign || undefined,
    utm_content: order.utm_content || undefined,
    utm_term: order.utm_term || undefined,
  };

  const res = await fetch("https://api.veopag.com/api/payments/deposit", {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok) {
    console.error("VeoPag deposit error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (VeoPag)", details: data ?? text, status: 502 };
  }
  console.log("VeoPag deposit response", text.slice(0, 2000));

  // Response can be 201 { qrCodeResponse: {...} } or 200 idempotent { qrcode, transaction_id }
  const qr = data?.qrCodeResponse ?? data?.qr_code_response ?? data?.data?.qrCodeResponse ?? data?.data?.qr_code_response ?? {};
  const pix_code: string | null =
    qr.qrcode || qr.qrCode || qr.qr_code || qr.pixCode || qr.pix_code ||
    qr.copyPaste || qr.copy_paste || qr.emv || qr.brcode ||
    data?.qrcode || data?.qrCode || data?.qr_code || data?.pixCode || data?.pix_code ||
    data?.copyPaste || data?.copy_paste || data?.emv || data?.brcode ||
    data?.data?.qrcode || data?.data?.qrCode || data?.data?.pixCode || data?.data?.pix_code ||
    data?.data?.copyPaste || data?.data?.copy_paste || data?.data?.emv || data?.data?.brcode || null;
  const provider_order_id: string | null =
    qr.transactionId || qr.transaction_id || data?.transaction_id || data?.id || null;

  if (!pix_code) {
    return { error: "Resposta do provedor sem código PIX (VeoPag)", details: data, status: 502 };
  }
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ Hotzfy path ============
// Docs: https://glccldyjevnmoogakqxw.supabase.co/functions/v1/pix-api
// Auth: Bearer sk_live_... ; POST /v1/pix/charges returns { data: { id, pix: { qr_code, copy_paste, expires_at } } }
async function createPixHotzfy(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["HOTZFY_API_KEY"]);
  const apiKey = cfg.HOTZFY_API_KEY;
  if (!apiKey) {
    return { error: "Credenciais Hotzfy ausentes — configure HOTZFY_API_KEY no painel admin.", status: 500 };
  }

  const payload = {
    amount_cents: order.amount_cents,
    customer: {
      name: order.customer_name,
      email: order.customer_email,
      document: (order.customer_cpf || "").replace(/\D/g, ""),
      phone: (order.customer_phone || "").replace(/\D/g, "") || undefined,
    },
    external_id: order.id,
    expires_in_minutes: 30,
    metadata: {
      order_id: order.id,
      offer_type: order.offer_type,
    },
  };

  const res = await fetch("https://glccldyjevnmoogakqxw.supabase.co/functions/v1/pix-api/v1/pix/charges", {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": `order_${order.id}`,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }

  if (!res.ok) {
    console.error("Hotzfy charge error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (Hotzfy)", details: data ?? text, status: 502 };
  }
  console.log("Hotzfy charge response", text.slice(0, 2000));

  const root = data?.data ?? data ?? {};
  const pix = root.pix ?? {};
  const pix_code: string | null = pix.copy_paste || pix.qr_code || null;
  const provider_order_id: string | null = root.id || null;

  if (!pix_code) {
    return { error: "Resposta do provedor sem código PIX (Hotzfy)", details: data, status: 502 };
  }
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ ÁtomoPay path ============
// Docs: https://managerv2.atomopay.com.br/docs — POST /sales com header x-api-key.
// Privacidade: só valor + identidade do pagador, nunca nome do produto.
// idempotency-key = order.id evita 2 PIX para o mesmo pedido em retentativas.
const ATOMOPAY_BASE = "https://appv2.atomopay.com.br/api";
// Only an opaque code is sent in product-name/description fields.
async function createPixAtomopay(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["ATOMOPAY_API_KEY"]);
  const apiKey = cfg.ATOMOPAY_API_KEY || Deno.env.get("STRIPE_LIVE_API_KEY") || "";
  if (!apiKey) return { error: "Chave ÁtomoPay ausente (ATOMOPAY_API_KEY).", status: 500 };
  const doc = (order.customer_cpf || "").replace(/\D/g, "");
  const amount = Number((order.amount_cents / 100).toFixed(2));
  const name = GATEWAY_PRODUCT_CODE;
  const payload = {
    amount,
    description: name,
    items: [{ description: name, quantity: 1, unitPrice: amount, tangible: false }],
    externalId: order.id,
    postbackUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/atomopay-webhook`,
    customer: {
      document: doc,
      name: order.customer_name || undefined,
      email: order.customer_email || undefined,
      phone: (order.customer_phone || "").replace(/\D/g, "") || undefined,
    },
  };
  const res = await fetch(`${ATOMOPAY_BASE}/sales`, {
    method: "POST",
    signal,
    headers: { "x-api-key": apiKey, "idempotency-key": `order-${order.id}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok) {
    console.error("ÁtomoPay sales error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (ÁtomoPay)", details: data ?? text, status: 502 };
  }
  const pix_code: string | null = data?.pixCode || null;
  const provider_order_id: string | null = data?.id || null;
  if (!pix_code) return { error: "Resposta do provedor sem código PIX (ÁtomoPay)", details: data, status: 502 };
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ Mangofy path ============
// Docs: https://app.mangofy.com.br/checkout/doc — POST /payment/pix (valores em centavos).
// Privacidade: item com nome neutro, nunca o nome real do produto.
async function createPixMangofy(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["MANGOFY_API_KEY", "MANGOFY_STORE_CODE"]);
  if (!cfg.MANGOFY_API_KEY || !cfg.MANGOFY_STORE_CODE) return { error: "Credenciais Mangofy ausentes.", status: 500 };
  const name = GATEWAY_PRODUCT_CODE;
  const phone = (order.customer_phone || "").replace(/\D/g, "");
  const payload = {
    external_code: order.id,
    payment_method: "pix",
    payment_format: "regular",
    installments: 1,
    payment_amount: order.amount_cents,
    shipping_amount: 0,
    postback_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/mangofy-webhook`,
    items: [{ code: GATEWAY_PRODUCT_CODE, name, quantity: 1, price: order.amount_cents }],
    customer: {
      email: order.customer_email,
      name: order.customer_name,
      document: (order.customer_cpf || "").replace(/\D/g, ""),
      phone: phone.startsWith("55") ? phone : `55${phone}`,
      ip: order.client_ip || "127.0.0.1",
    },
    pix: { expires_in_days: 1 },
  };
  const res = await fetch(`${MANGOFY_BASE}/payment`, {
    method: "POST", signal,
    headers: mangofyHeaders(cfg.MANGOFY_API_KEY, cfg.MANGOFY_STORE_CODE),
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok) {
    console.error("Mangofy pix error", res.status, text.slice(0, 500));
    return { error: "Falha ao gerar PIX no provedor (Mangofy)", details: data ?? text, status: 502 };
  }
  const d = data?.data ?? data;
  const pix_code: string | null = d?.pix?.pix_qrcode_text || null;
  const provider_order_id: string | null = d?.payment_code || null;
  if (!pix_code) return { error: "Resposta do provedor sem código PIX (Mangofy)", details: data, status: 502 };
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ Flow (Payflows) path ============
// Docs: https://app.payflows-oficial.online/docs — POST /v1/gateway/pix/receive (valores em reais).
// Privacidade: o item leva somente o código opaco, nunca o nome real do produto.
async function createPixFlow(supabase: SBClient, order: any, signal?: AbortSignal) {
  const keys = await loadFlowKeys(supabase);
  if (!keys) return { error: "Credenciais Flow ausentes.", status: 500 };
  const amount = Number((order.amount_cents / 100).toFixed(2));
  const phone = (order.customer_phone || "").replace(/\D/g, "");
  const payload = {
    identifier: order.id,
    amount,
    client: {
      name: order.customer_name,
      email: order.customer_email,
      document: (order.customer_cpf || "").replace(/\D/g, ""),
      ...(phone ? { phone } : {}),
    },
    products: [{ id: GATEWAY_PRODUCT_CODE, name: GATEWAY_PRODUCT_CODE, quantity: 1, price: amount }],
    callbackUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/flow-webhook`,
  };
  const res = await fetch(`${FLOW_BASE}/v1/gateway/pix/receive`, {
    method: "POST", signal, headers: flowHeaders(keys), body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* ignore */ }
  // O identifier é único na Flow: se esta cobrança já existe (nova tentativa após
  // queda de conexão), reaproveitamos o mesmo PIX em vez de falhar ou cobrar de novo.
  if (res.status === 409 && data?.errorCode === "DUPLICATE_IDENTIFIER") {
    const tx = await fetchFlowTransaction(keys, { externalId: order.id }, signal);
    const code: string | null = tx.data?.pixInformation?.qrCode || null;
    if (tx.ok && code && String(tx.data.status).toUpperCase() === "PENDING") {
      return { pix_code: code, provider_order_id: String(tx.data.id), pix_qr_image: buildQrFromCode(code) };
    }
  }
  if (!res.ok) {
    console.error("Flow pix error", res.status, text.slice(0, 500));
    return { error: "Falha ao gerar PIX no provedor (Flow)", details: data ?? text, status: 502 };
  }
  const pix_code: string | null = data?.pix?.code || null;
  const provider_order_id: string | null = data?.transactionId || data?.order?.id || null;
  if (!pix_code) return { error: "Resposta do provedor sem código PIX (Flow)", details: { status: data?.status }, status: 502 };
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// ============ BSPay path ============
// Docs: https://dev.bspay.co — OAuth2 client credentials + POST /v2/transactions/cashin.
// Privacidade: só valor + identidade do pagador, nunca nome do produto.
async function createPixBspay(supabase: SBClient, order: any, signal?: AbortSignal) {
  const cfg = await loadConfig(supabase, ["BSPAY_CLIENT_ID", "BSPAY_CLIENT_SECRET"]);
  if (!cfg.BSPAY_CLIENT_ID || !cfg.BSPAY_CLIENT_SECRET) {
    return { error: "Credenciais BSPay ausentes — configure BSPAY_CLIENT_ID e BSPAY_CLIENT_SECRET no painel admin.", status: 500 };
  }
  const tokRes = await fetch("https://api.bspay.co/v2/oauth/token", {
    method: "POST",
    signal,
    headers: {
      Authorization: `Basic ${btoa(`${cfg.BSPAY_CLIENT_ID}:${cfg.BSPAY_CLIENT_SECRET}`)}`,
      "Content-Type": "application/json", Accept: "application/json",
    },
    body: JSON.stringify({ grant_type: "client_credentials" }),
  });
  const tokText = await tokRes.text();
  let tok: any = null; try { tok = JSON.parse(tokText); } catch { /* ignore */ }
  const accessToken = tok?.access_token ?? tok?.data?.access_token;
  if (!tokRes.ok || !accessToken) {
    console.error("BSPay token error", tokRes.status, tokText);
    return { error: "Falha ao autenticar no provedor (BSPay)", details: tok ?? tokText, status: 502 };
  }
  const payload = {
    amount: Number((order.amount_cents / 100).toFixed(2)),
    currency: "BRL",
    external_id: order.id,
    postback_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/bspay-webhook`,
    payer: {
      name: order.customer_name,
      document: (order.customer_cpf || "").replace(/\D/g, ""),
      email: order.customer_email || undefined,
    },
  };
  const res = await fetch("https://api.bspay.co/v2/transactions/cashin", {
    method: "POST",
    signal,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok || data?.success === false) {
    console.error("BSPay cashin error", res.status, text);
    return { error: "Falha ao gerar PIX no provedor (BSPay)", details: data ?? text, status: 502 };
  }
  const d = data?.data ?? data ?? {};
  const pix_code: string | null = d.payment_info?.qrcode || d.qrcode || null;
  const provider_order_id: string | null = d.transaction_id || null;
  if (!pix_code) return { error: "Resposta do provedor sem código PIX (BSPay)", details: data, status: 502 };
  return { pix_code, provider_order_id, pix_qr_image: buildQrFromCode(pix_code) };
}

// PhanterPay removida do sistema (provedor descontinuado pelo dono da loja).


// Fechada por padrão; só reabre se o segredo STORE_CHECKOUT_OPEN for criado (os testes do código preservado o definem).
const STORE_CHECKOUT_CLOSED = !Deno.env.get("STORE_CHECKOUT_OPEN");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // A loja saiu do ar em 16/12/2026: este projeto agora é a plataforma de rastreio.
  // O código abaixo fica preservado; novos pedidos da loja antiga são recusados.
  if (STORE_CHECKOUT_CLOSED) {
    return new Response(JSON.stringify({ error: "Loja encerrada. Novos pedidos não são aceitos." }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const body = (await req.json()) as Body;
    if (!body.order_id || typeof body.order_id !== "string") {
      return jsonResponse({ error: "order_id required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: order, error } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (error) return jsonResponse({ error: "Não conseguimos consultar o pedido agora" }, 503);
    if (!order) return jsonResponse({ error: "Pedido não encontrado" }, 404);
    if (order.status === "paid") return jsonResponse({ status: "paid" });

    if (["canceled", "cancelled", "refunded"].includes(order.status)) {
      return jsonResponse({ error: "Pedido cancelado ou reembolsado. Não efetue o pagamento." }, 409);
    }

    if (order.pix_code) {
      return jsonResponse({
        pix_code: order.pix_code,
        pix_qr_image: order.pix_qr_image || buildQrFromCode(order.pix_code),
        access_token: order.access_token,
        provider_order_id: order.provider_order_id,
      });
    }




    // A conditional lease prevents overlapping checkout/recovery calls from creating charges.
    const lease = new Date().toISOString();
    const staleLease = new Date(Date.now() - 90_000).toISOString();
    const { data: claimed, error: claimError } = await supabase.from("orders")
      .update({ pix_lock_at: lease }).eq("id", order.id)
      .in("status", ["pending", "waiting_payment"]).is("pix_code", null)
      .or(`pix_lock_at.is.null,pix_lock_at.lt.${staleLease}`)
      .select("id").maybeSingle();
    if (claimError) return jsonResponse({ error: "Não foi possível iniciar o PIX. Tente novamente." }, 503);
    if (!claimed) return jsonResponse({ pix_pending: true, message: "Seu PIX está sendo preparado" }, 202);
    const releaseLease = async () => {
      await supabase.from("orders").update({ pix_lock_at: null })
        .eq("id", order.id).eq("pix_lock_at", lease).in("status", ["pending", "waiting_payment"]);
    };

    // Read active gateway (body.gateway é apenas para testes internos de integração)
    const gwCfg = await loadConfig(supabase, ["PAYMENT_GATEWAY"]);
    const gateway = (body.gateway || gwCfg.PAYMENT_GATEWAY || "fruitfy").toLowerCase();


    // ---- Resiliência de geração de PIX ----
    // Um gateway fora do ar (ex.: 504 da Cloudflare) deixava o pedido "pending"
    // sem código, matando a conversão. Agora: 1 retry no gateway ativo e, se
    // ainda falhar, failover automático para os outros gateways configurados.
    // Cada tentativa tem timeout próprio para nunca travar o checkout.
    const runGateway = (name: string, signal: AbortSignal) => {
      switch (name) {
        case "venopag": return createPixVenopag(supabase, order, signal);
        case "veopag": return createPixVeopag(supabase, order, signal);
        case "hotzfy": return createPixHotzfy(supabase, order, signal);
        case "bspay": return createPixBspay(supabase, order, signal);
        case "atomopay": return createPixAtomopay(supabase, order, signal);
        case "mangofy": return createPixMangofy(supabase, order, signal);
        case "flow": return createPixFlow(supabase, order, signal);
        
        default: return createPixFruitfy(supabase, order, signal);
      }
    };

    const ATTEMPT_TIMEOUT_MS = 20_000;
    const withTimeout = async (name: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
      try {
        return await runGateway(name, controller.signal);
      } catch (e) {
        return { error: controller.signal.aborted ? `Timeout no provedor (${name})` : `Erro de rede no provedor (${name}): ${String(e)}`, status: 502 };
      } finally { clearTimeout(timer); }
    };

    // Fila de emergência por gateway ativo (definida pelo dono):
    //  - Fruitfy ativa -> VeoPag
    //  - VeoPag ativa  -> Fruitfy
    // PhanterPay e PodPay foram removidas do sistema.
    // O gateway ativo entra sempre primeiro; se não gerar o PIX, a próxima
    // tentativa é automática, sem o cliente perceber.
    const DEFAULT_CHAIN = ["fruitfy", "veopag"];
    const CHAIN_BY_ACTIVE: Record<string, string[]> = {
      bspay: ["fruitfy", "veopag"],
      atomopay: ["fruitfy", "veopag"],
      mangofy: ["fruitfy", "veopag"],
      flow: ["fruitfy", "veopag"],
      fruitfy: ["veopag"],
      veopag: ["fruitfy"],
    };
    const chain = CHAIN_BY_ACTIVE[gateway] ?? DEFAULT_CHAIN;
    const fallbackOrder = body.gateway
      ? [gateway]
      : [gateway, ...chain.filter((g) => g !== gateway)];




    let result: Awaited<ReturnType<typeof withTimeout>> | null = null;
    // Gateway que efetivamente gerou o PIX (pode diferir do ativo em caso de failover).
    // É o valor gravado em orders.gateway e usado no relatório de conversão por gateway.
    let usedGateway: string = gateway;
    for (const candidate of fallbackOrder) {
      console.log("generate-pix dispatch", { order_id: order.id, gateway: candidate });
      result = await withTimeout(candidate);
      if (!("error" in result)) {
        usedGateway = candidate;
        if (candidate !== gateway) {
          console.warn("generate-pix failover usado", { order_id: order.id, from: gateway, to: candidate });
        }
        break;
      }

      // Credenciais ausentes (500): gateway não configurado, pula sem gastar tempo.
      console.error("generate-pix tentativa falhou", { gateway: candidate, error: result.error });
      await logServerError(supabase, {
        source: "generate-pix",
        scope: "gateway_attempt_failed",
        severity: "warn",
        message: result.error,
        order_id: order.id,
        gateway: candidate,
        details: { status: (result as { status?: number }).status ?? null },
      });
    }

    if (!result || "error" in result) {

      await logServerError(supabase, {
        source: "generate-pix",
        scope: "pix_generate_failed",
        message: result?.error ?? "Falha ao gerar PIX",
        order_id: order.id,
        gateway,
        details: { tried: fallbackOrder },
      });
      await releaseLease();
      // Nenhum provedor gerou o PIX: avisa o dono no WhatsApp na hora.
      await sendWhatsAppAlert(supabase, {
        key: "pix_generate_failed",
        throttleMinutes: 10,
        text: `🚨 PIX NAO GERADO\nTodos os provedores falharam (${fallbackOrder.join(" -> ")}).\nUltimo erro: ${result?.error ?? "desconhecido"}\nPedido: ${order.id}`,
      });
      return jsonResponse(
        { error: result?.error ?? "Falha ao gerar PIX", details: (result as any)?.details },
        (result as any)?.status || 502,
      );
    }



    const { pix_code, provider_order_id, pix_qr_image } = result;

    const fwd = req.headers.get("x-forwarded-for");
    const client_ip = fwd ? fwd.split(",")[0].trim() : null;

    let pixSaved = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: saved, error: pixSaveError } = await supabase.from("orders").update({
        pix_code, pix_generated_at: new Date().toISOString(), pix_qr_image,
        provider_order_id, gateway: usedGateway, client_ip,
        status: provider_order_id ? "waiting_payment" : order.status,
        pix_lock_at: null, updated_at: new Date().toISOString(),
      }).eq("id", order.id).eq("pix_lock_at", lease)
        .in("status", ["pending", "waiting_payment"]).select("id").maybeSingle();
      if (!pixSaveError) {
        if (!saved) return jsonResponse({ pix_pending: true }, 202);
        pixSaved = true;
        break;
      }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 300));
    }
    if (!pixSaved) {
      await logServerError(supabase, { source: "generate-pix", scope: "pix_generate_failed",
        message: "Não foi possível salvar o PIX após três tentativas", order_id: order.id, gateway: usedGateway });
      return jsonResponse({ error: "Não foi possível salvar o PIX. Seu pedido continua salvo." }, 503);
    }
    // The PIX response must not wait for email; the managed retry also recovers failures.
    const emailWork = dispatchPixEmail(supabase, order.id, "generated")
      .catch(error => console.error("PIX generated email failed", String(error)));
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(emailWork);
    else await emailWork;

    // AddPaymentInfo via CAPI: o PIX foi gerado (id `api_<pedido>`, espelhado na tela do PIX).
    try {
      const nameParts = (order.customer_name || "").trim().split(/\s+/);
      const firstName = nameParts[0] || undefined;
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;
      const capiUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/meta-capi`;
      const capiPayload = {
        event_name: "AddPaymentInfo",
        event_id: `api_${order.id}`,
        test_event: order.is_test === true,
        order_id: order.id,
        source: "generate-pix",
        action_source: "website" as const,
        source_url: order.source_url || undefined,
        user_data: {
          email: order.customer_email,
          phone: order.customer_phone,
          cpf: order.customer_cpf,
          first_name: firstName,
          last_name: lastName,
          city: order.address_city,
          state: order.address_state,
          zip: order.cep,
          country: "br",
          fbp: order.fbp || undefined,
          fbc: order.fbc || undefined,
          client_ip: client_ip || order.client_ip || undefined,
          user_agent: req.headers.get("user-agent") || order.user_agent || undefined,
          // Id do pedido + id do navegador: liga o evento do servidor à
          // sessão do Pixel e eleva a qualidade de correspondência.
          external_id: [order.id, order.visitor_id].filter(Boolean),
        },
        custom_data: {
          currency: "BRL",
          value: Number((order.amount_cents / 100).toFixed(2)),
          content_type: "product",
          content_ids: [order.offer_type],
          contents: [
            {
              id: order.offer_type,
              quantity: order.quantity,
              item_price: Number((order.amount_cents / order.quantity / 100).toFixed(2)),
            },
          ],
          num_items: order.quantity,
          order_id: order.id,
        },
      };
      fetch(capiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify(capiPayload),
      }).catch((e) => console.error("AddPaymentInfo CAPI failed", e));
    } catch (e) {
      console.error("AddPaymentInfo CAPI build failed", e);
    }

    return jsonResponse({
      pix_code,
      pix_qr_image,
      provider_order_id,
      access_token: order.access_token,
    });
  } catch (e) {
    console.error("generate-pix exception", e);
    return jsonResponse({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
