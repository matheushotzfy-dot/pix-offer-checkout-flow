import { legacyStoreClosed } from "../_shared/legacy-store.ts";
import { postUtmify } from "../_shared/utmify-http.ts";
// Edge function: hotzfy-webhook
// Receives Hotzfy PIX payment webhooks (HMAC-SHA256 signed).
// - Validates x-hotzfy-signature against HOTZFY_WEBHOOK_SECRET
// - Updates local order status
// - On paid: fires Meta CAPI Purchase (dedup), UTMify paid (dedup), sends order email
import { utmifyDate } from "../_shared/utmify-date.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { buildPurchaseCustomData } from "../_shared/purchase-contents.ts";
import { utmifyCommission } from "../_shared/utmify-fee.ts";
import { claimPurchaseEvent, releasePurchaseEvent, claimUtmifyPaid, releaseUtmifyPaid } from "../_shared/utmify-dispatch.ts";
import { skipUtmify } from "../_shared/test-order.ts";
import { utmifyTracking } from "../_shared/utmify-tracking.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-hotzfy-signature, x-hotzfy-event, x-hotzfy-delivery",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface HotzfyPayload {
  event?: string;
  data?: {
    transaction_id?: string;
    external_id?: string;
    status?: string;
    amount_cents?: number;
    net_amount_cents?: number;
  };
  timestamp?: string;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0) return new Uint8Array();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
    if (Number.isNaN(out[i])) return new Uint8Array();
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function computeHmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const raw = await req.text();
  let payload: HotzfyPayload;
  try {
    payload = JSON.parse(raw) as HotzfyPayload;
  } catch {
    return jsonResponse({ error: "invalid json" }, 400);
  }

  console.log("hotzfy-webhook received", {
    event: payload.event,
    external_id: payload.data?.external_id,
    transaction_id: payload.data?.transaction_id,
    status: payload.data?.status,
    raw: raw.slice(0, 1000),
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const getConfig = async (key: string): Promise<string | undefined> => {
    const { data } = await supabase
      .from("configurations")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    return (data as { value?: string } | null)?.value || Deno.env.get(key);
  };

  // Verify signature (skip only if no secret configured — allows initial testing)
  const secret = await getConfig("HOTZFY_WEBHOOK_SECRET");
  if (secret) {
    const provided = req.headers.get("x-hotzfy-signature") || "";
    const computed = await computeHmacHex(secret, raw);
    const ok = timingSafeEqual(hexToBytes(provided), hexToBytes(computed));
    if (!ok) {
      console.warn("hotzfy-webhook: invalid signature");
      return jsonResponse({ error: "invalid_signature" }, 401);
    }
  } else {
    console.warn("hotzfy-webhook: HOTZFY_WEBHOOK_SECRET not set — skipping signature check");
  }

  const data = payload.data || {};
  const providerOrderId = data.transaction_id;
  const externalId = data.external_id;
  const rawStatus = (data.status || "").toLowerCase();
  const event = (payload.event || "").toLowerCase();

  const isPaid = event === "payment.completed" || rawStatus === "completed";
  const isRefunded = event === "payment.refunded" || rawStatus === "refunded";
  const isFailed = event === "payment.failed" || rawStatus === "failed";
  const isCanceled = event === "payment.cancelled" || rawStatus === "cancelled";

  // Find local order — prefer external_id (our order.id), fallback to provider id
  let order: any = null;
  if (externalId) {
    const { data: found } = await supabase
      .from("orders")
      .select("*")
      .eq("id", externalId)
      .maybeSingle();
    order = found;
  }
  if (!order && providerOrderId) {
    const { data: found } = await supabase
      .from("orders")
      .select("*")
      .eq("provider_order_id", providerOrderId)
      .maybeSingle();
    order = found;
  }

  if (!order) {
    console.warn("hotzfy-webhook: order not found", { externalId, providerOrderId });
    return jsonResponse({ ok: true, ignored: "order not found" });
  }

  let newStatus = order.status;
  if (isPaid) newStatus = "paid";
  else if (isRefunded) newStatus = "refunded";
  else if (isCanceled) newStatus = "canceled";
  else if (isFailed) newStatus = "failed";

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (newStatus !== order.status) updates.status = newStatus;
  if (providerOrderId && !order.provider_order_id) updates.provider_order_id = providerOrderId;
  if (Object.keys(updates).length > 1) {
    const { error: updateError } = await supabase.from("orders").update(updates).eq("id", order.id);
    if (updateError) {
      console.error("order status persistence failed", { order_id: order.id });
      return jsonResponse({ error: "order update failed" }, 500);
    }
  }

  // Prioridade: confirmar por e-mail após salvar o pagamento, antes de Meta/UTMify.
  // Falha de envio não desfaz o PIX; sem marca de envio, o retry pode recuperar.
  if (isPaid) {
    try {
      const emailResponse = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-order-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({ order_id: order.id }),
      });
      if (!emailResponse.ok) {
        console.error("send-order-email failed", { order_id: order.id, status: emailResponse.status });
      }
    } catch {
      console.error("send-order-email exception", { order_id: order.id });
    }
  }

  // Meta CAPI Purchase (deduped)
  if (isPaid && await claimPurchaseEvent(supabase, order.id)) {
    try {
      const nameParts = (order.customer_name || "").trim().split(/\s+/);
      const firstName = nameParts[0] || undefined;
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

      const capiUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/meta-capi`;
      const capiPayload = {
        event_name: "Purchase",
        event_id: `purchase_${order.id}`,
        test_event: order.is_test === true,
        order_id: order.id,
        source: "hotzfy-webhook",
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
          client_ip: order.client_ip || undefined,
          user_agent: order.user_agent || undefined,
          // Mesmo conjunto de ids do navegador (visitor_id) + id do pedido:
          // é isso que liga o evento do servidor à sessão do Pixel.
          external_id: [order.id, order.visitor_id].filter(Boolean),
        },
        custom_data: buildPurchaseCustomData(order),
      };

      const capiRes = await fetch(capiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify(capiPayload),
      });
      if (capiRes.ok) {
        await supabase
          .from("orders")
          .update({ purchase_event_sent_at: new Date().toISOString() })
          .eq("id", order.id);
      } else {
        await releasePurchaseEvent(supabase, order.id);
        console.error("Purchase CAPI failed (hotzfy)", capiRes.status, await capiRes.text());
      }
    } catch (e) {
      await releasePurchaseEvent(supabase, order.id);
      console.error("Purchase CAPI exception (hotzfy)", e);
    }
  }

  // UTMify
  const utmifyStatus = isPaid ? "paid" : isRefunded ? "refunded" : null;
  if (utmifyStatus && !skipUtmify(order)) {
    const alreadySent = utmifyStatus === "paid" && !(await claimUtmifyPaid(supabase, order.id));
    if (!alreadySent) {
      try {
        const UTMIFY_API_TOKEN = await getConfig("UTMIFY_API_TOKEN");
        if (!UTMIFY_API_TOKEN) {
          await releaseUtmifyPaid(supabase, order.id);
          throw new Error("UTMIFY_API_TOKEN not configured");
        }
        if (UTMIFY_API_TOKEN) {
          const productName = utmifyProductName(order);
          const utmifyPayload = {
            orderId: order.id,
            platform: "BeautyFlash",
            paymentMethod: "pix",
            status: utmifyStatus,
            createdAt: utmifyDate(order.created_at),
            ...(utmifyStatus === "paid" ? { approvedDate: utmifyDate() } : {}),
            ...(utmifyStatus === "refunded" ? { refundedDate: utmifyDate() } : {}),
            customer: {
              name: order.customer_name,
              email: order.customer_email,
              phone: order.customer_phone,
              document: order.customer_cpf,
            },
            products: [{
              id: productName, name: productName, planId: productName, planName: productName,
              quantity: order.quantity, priceInCents: order.amount_cents,
            }],
            trackingParameters: utmifyTracking(order),
            commission: utmifyCommission(order.amount_cents),
          };
          const utmRes = await postUtmify(UTMIFY_API_TOKEN, utmifyPayload);
          if (!utmRes.ok && utmifyStatus === "paid") await releaseUtmifyPaid(supabase, order.id);
          if (utmRes.ok && utmifyStatus === "paid") {
            await supabase
              .from("orders")
              .update({ utmify_purchase_sent_at: new Date().toISOString() })
              .eq("id", order.id);
          }
          console.log("UTMify sent (hotzfy)", { order_id: order.id, status: utmifyStatus, ok: utmRes.ok });
        }
      } catch (e) {
        if (isPaid) await releaseUtmifyPaid(supabase, order.id);
        console.error("UTMify exception (hotzfy)", e);
      }
    }
  }



  return jsonResponse({ ok: true });
});
