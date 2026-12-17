// Eventos para o sistema de vendas do sócio (split): cada rastreio novo vale
// R$ 1 descontado do seller lá. O evento leva seller, cliente e produtos.
// Envio: POST JSON em PARTNER_WEBHOOK_URL, assinado com HMAC-SHA256 quando
// PARTNER_WEBHOOK_SECRET existe; token opcional em PARTNER_WEBHOOK_TOKEN.
// deno-lint-ignore-file no-explicit-any
import { sellerItems, SITE_URL } from "./shipping-brand.ts";
import { trackingCode } from "./seller-order.ts";

declare const Deno: { env: { get(name: string): string | undefined } };

export const TRACKING_CREATED = "rastreio.criado";
export const TRACKING_FEE_CENTS = 100;
export const MAX_ATTEMPTS = 40; // ~8 dias de tentativas (esperas de até 6 h)

const env = (k: string): string => (Deno.env.get(k) ?? "").trim();

export interface PartnerStore { id: string; name?: string | null; contact_name?: string | null; contact_email?: string | null; phone?: string | null }

/** Corpo do evento `rastreio.criado`. Só lê o pedido; nunca altera nada. */
export function buildTrackingCreatedEvent(order: any, store: PartnerStore, now = new Date()) {
  const code = trackingCode(order.id);
  const items = sellerItems(order);
  const single = items.length === 1;
  const produtos = items.map((i) => {
    const unit = i.amount_cents ?? (single && i.quantity > 0 && Number(order.amount_cents) % i.quantity === 0 ? Number(order.amount_cents) / i.quantity : null);
    return {
      nome: i.name,
      descricao: i.description,
      quantidade: i.quantity,
      valor_unitario_centavos: unit,
      valor_total_centavos: unit === null ? (single ? Number(order.amount_cents) : null) : unit * i.quantity,
      foto_url: i.image_url || null,
    };
  });
  return {
    event: TRACKING_CREATED,
    event_id: order.id as string,
    created_at: now.toISOString(),
    seller: {
      conx_id: store.id,
      nome: store.name ?? null,
      responsavel: store.contact_name ?? null,
      email: store.contact_email ?? null,
      telefone: store.phone ?? null,
    },
    cobranca: { valor_centavos: TRACKING_FEE_CENTS, moeda: "BRL", descricao: `Rastreio ConX ${code}` },
    rastreio: {
      codigo: code,
      url: `${SITE_URL}/rastreio/${code}`,
      url_reembolso: `${SITE_URL}/reembolso/${code}`,
      referencia_pedido: order.external_reference ?? null,
      criado_em: order.created_at ?? null,
    },
    pedido: {
      valor_total_centavos: Number(order.amount_cents) || 0,
      quantidade_itens: produtos.reduce((s, p) => s + p.quantidade, 0),
    },
    cliente: {
      nome: order.customer_name ?? null,
      email: order.customer_email ?? null,
      telefone: order.customer_phone ?? null,
      cpf: order.customer_cpf ?? null,
      endereco: {
        cep: order.cep ?? null,
        rua: order.address_street ?? null,
        numero: order.address_number ?? null,
        complemento: order.address_complement ?? null,
        bairro: order.address_neighborhood ?? null,
        cidade: order.address_city ?? null,
        uf: order.address_state ?? null,
      },
    },
    produtos,
  };
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Cabeçalhos do envio. Assinatura = HMAC-SHA256(secret, `${timestamp}.${corpo}`). */
export async function partnerHeaders(event: string, eventId: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "ConX-Webhooks/1.0",
    "X-ConX-Event": event,
    "X-ConX-Event-Id": eventId,
    "X-ConX-Timestamp": String(timestamp),
  };
  const secret = env("PARTNER_WEBHOOK_SECRET");
  if (secret) h["X-ConX-Signature"] = `sha256=${await hmacHex(secret, `${timestamp}.${body}`)}`;
  const token = env("PARTNER_WEBHOOK_TOKEN");
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

/** Espera até a próxima tentativa: 1, 2, 4, 8… minutos, no máximo 6 horas. */
export const retryDelayMs = (attempts: number): number => Math.min(2 ** Math.max(0, attempts - 1), 360) * 60_000;

/** Envia um evento já gravado e atualiza seu status. Nunca lança. */
export async function deliverPartnerEvent(db: any, row: { id: string; event: string; order_id: string; payload: unknown; attempts: number }): Promise<"sent" | "pending" | "failed" | "skipped"> {
  const url = env("PARTNER_WEBHOOK_URL");
  if (!url) return "skipped";
  const body = JSON.stringify(row.payload);
  const attempts = row.attempts + 1;
  let httpStatus: number | null = null;
  let error: string | null = null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, { method: "POST", headers: await partnerHeaders(row.event, row.order_id, body), body, signal: ctrl.signal });
    httpStatus = res.status;
    const text = (await res.text().catch(() => "")).slice(0, 300);
    if (res.ok) {
      await db.from("partner_events").update({ status: "sent", attempts, sent_at: new Date().toISOString(), last_http_status: httpStatus, last_error: null }).eq("id", row.id);
      return "sent";
    }
    error = `HTTP ${res.status}${text ? `: ${text}` : ""}`;
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 300) : "falha de rede";
  } finally {
    clearTimeout(timer);
  }
  const status = attempts >= MAX_ATTEMPTS ? "failed" : "pending";
  await db.from("partner_events").update({
    status, attempts, last_http_status: httpStatus, last_error: error,
    next_attempt_at: new Date(Date.now() + retryDelayMs(attempts)).toISOString(),
  }).eq("id", row.id);
  console.error("partner event not delivered", row.event, row.order_id.slice(0, 8), error);
  return status;
}

/** Grava (uma vez por pedido) e tenta enviar o `rastreio.criado`. Pedido de teste não gera cobrança. */
export async function emitTrackingCreated(db: any, orderId: string): Promise<string> {
  const { data: order, error } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error || !order) return "failed";
  if (order.is_test || !order.store_id) return "skipped";
  const { data: store } = await db.from("stores").select("id, name, contact_name, contact_email, phone").eq("id", order.store_id).maybeSingle();
  if (!store) return "failed";
  const payload = buildTrackingCreatedEvent(order, store);
  const { data: row, error: insErr } = await db.from("partner_events")
    .insert({ event: TRACKING_CREATED, order_id: order.id, store_id: store.id, payload })
    .select("id, event, order_id, payload, attempts").maybeSingle();
  if (insErr || !row) return insErr?.code === "23505" ? "skipped" : "failed";
  return deliverPartnerEvent(db, row);
}
