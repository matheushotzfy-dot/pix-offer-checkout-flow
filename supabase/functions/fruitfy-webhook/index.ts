import { legacyStoreClosed } from "../_shared/legacy-store.ts";
import { postUtmify } from "../_shared/utmify-http.ts";
// Edge function: fruitfy-webhook
// Receives Fruitfy order events (order_generated, order_paid, order_canceled, ...) and:
//   - links our order to the Fruitfy provider_order_id (on order_generated)
//   - updates the order status in our DB
//   - on order_paid, fires a server-side Purchase event to Meta CAPI (deduped by event_id = order.id)
import { utmifyDate } from "../_shared/utmify-date.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { netValueFromCents } from "../_shared/net-value.ts";
import { buildPurchaseCustomData } from "../_shared/purchase-contents.ts";
import { utmifyCommission } from "../_shared/utmify-fee.ts";
import { claimPurchaseEvent, claimUtmifyKey, claimUtmifyPaid, releasePurchaseEvent, releaseUtmifyPaid } from "../_shared/utmify-dispatch.ts";
import { skipUtmify } from "../_shared/test-order.ts";
import { utmifyTracking } from "../_shared/utmify-tracking.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface WebhookPayload {
  event?: string;
  webhook_id?: string;
  order?: {
    id?: string;
    uuid?: string;
    status?: string;
    payment_method?: string;
    total_paid_amount?: number; // cents
    total_gross_amount?: number; // cents
    paid_at?: string | null;
    customer?: {
      name?: string;
      email?: string;
      phone?: string;
      document?: string;
    };
    items?: Array<{ code?: string; description?: string; quantity?: number; amount?: number }>;
    main_product?: { id?: string; name?: string };
  };
  store?: { id?: string; name?: string };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function digits(s: string | undefined | null): string {
  return (s || "").replace(/\D/g, "");
}

function isConfirmedPaidPayload(payload: WebhookPayload): boolean {
  const event = payload.event;
  const status = (payload.order?.status || "").toLowerCase();
  const paidAmount = payload.order?.total_paid_amount ?? 0;
  const grossAmount = payload.order?.total_gross_amount ?? 0;

  return event === "order_paid"
    && (status === "paid" || Boolean(payload.order?.paid_at) || paidAmount > 0)
    && (paidAmount > 0 || grossAmount > 0);
}

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let payload: WebhookPayload;
  let rawText = "";
  try {
    rawText = await req.text();
    payload = JSON.parse(rawText) as WebhookPayload;
  } catch {
    return jsonResponse({ error: "invalid json" }, 400);
  }

  console.log("fruitfy-webhook received", {
    event: payload.event,
    webhook_id: payload.webhook_id,
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Helper to get configuration from DB
  const getConfig = async (key: string): Promise<string | undefined> => {
    const { data } = await supabase
      .from("configurations")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    return data?.value || Deno.env.get(key);
  };

  // ISOLATION: only accept events for THIS project's Fruitfy store / product.
  // Fruitfy webhooks can arrive from other stores that share the endpoint —
  // ignore them silently so we don't leak duplicated CAPI/UTMify events.
  const expectedStoreId = await getConfig("FRUITFY_STORE_ID");
  const expectedProductId = await getConfig("FRUITFY_PRODUCT_ID");
  const incomingStoreId = payload.store?.id;
  const incomingProductId = payload.order?.main_product?.id;
  if (expectedStoreId && incomingStoreId && incomingStoreId !== expectedStoreId) {
    console.log("fruitfy-webhook ignored: store mismatch", { incomingStoreId, expectedStoreId });
    return jsonResponse({ ok: true, ignored: "store mismatch" });
  }
  if (expectedProductId && incomingProductId && incomingProductId !== expectedProductId) {
    console.log("fruitfy-webhook ignored: product mismatch", { incomingProductId, expectedProductId });
    return jsonResponse({ ok: true, ignored: "product mismatch" });
  }

  const providerOrderId = payload.order?.uuid || payload.order?.id;
  if (!providerOrderId) {
    return jsonResponse({ ok: true, ignored: "no provider order id" });
  }

  // 1) Try to find our order by provider_order_id first
  let { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("provider_order_id", providerOrderId)
    .maybeSingle();

  // 2) Fallback: match on the most recent local order with the same email/cpf.
  // Fruitfy can send a different UUID in the webhook than the UUID returned by
  // PIX creation, so do not require provider_order_id to be null here. If this
  // fallback resolves, the local order becomes paid and the browser Pixel on the
  // PIX page can fire Purchase too, not only server-side CAPI.
  if (!order) {
    const email = payload.order?.customer?.email?.toLowerCase().trim();
    const cpf = digits(payload.order?.customer?.document);
    const amountCents = payload.order?.total_paid_amount || payload.order?.total_gross_amount || 0;
    if ((email || cpf) && amountCents > 0) {
      const q = supabase
        .from("orders")
        .select("*")
        .in("status", ["pending", "waiting_payment"])
        .eq("amount_cents", amountCents)
        .order("created_at", { ascending: false })
        .limit(1);
      if (email) q.eq("customer_email", email);
      if (cpf) q.eq("customer_cpf", cpf);
      const { data: matched } = await q.maybeSingle();
      if (matched) {
        order = matched;
        // Persist the link so future webhook events resolve directly
        await supabase
          .from("orders")
          .update({ provider_order_id: providerOrderId, updated_at: new Date().toISOString() })
          .eq("id", matched.id);
        console.log("Linked order by email/cpf fallback", {
          order_id: matched.id,
          previous_provider_order_id: matched.provider_order_id,
          provider_order_id: providerOrderId,
          amount_cents: amountCents,
        });
      }
    }
  }

  if (!order) {
    console.warn("Order not found for provider_order_id", providerOrderId);

    // Only fire unmatched-order CAPI/UTMify when we have POSITIVE proof this
    // event belongs to our store (store.id or main_product.id matched above).
    // Without that proof, do nothing — otherwise events from other stores
    // sharing this endpoint would double-post to our UTMify/Meta accounts.
    const belongsToUs =
      (expectedStoreId && incomingStoreId && incomingStoreId === expectedStoreId) ||
      (expectedProductId && incomingProductId && incomingProductId === expectedProductId);
    if (!belongsToUs) {
      return jsonResponse({ ok: true, ignored: "unmatched order without store proof" });
    }


    // Even without a matching order in our DB, fire CAPI + UTMify only for
    // confirmed paid/refund events using the webhook payload data directly.
    const webhookEvent = payload.event;
    const isConfirmedPaid = isConfirmedPaidPayload(payload);
    if (isConfirmedPaid || webhookEvent === "order_refunded") {
      const customer = payload.order?.customer;
      const amountCents = payload.order?.total_paid_amount || payload.order?.total_gross_amount || 0;
      const productName = utmifyProductName({ offer_type: "single" });

      // Fire Meta CAPI Purchase only when Fruitfy confirms the PIX was paid.
      if (isConfirmedPaid) {
        try {
          const nameParts = (customer?.name || "").trim().split(/\s+/);
          const firstName = nameParts[0] || undefined;
          const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

          const capiUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/meta-capi`;
          const capiPayload = {
            event_name: "Purchase",
            event_id: `purchase_${providerOrderId}`,
            source: "webhook-unmatched",
            action_source: "website" as const,
            user_data: {
              email: customer?.email,
              phone: customer?.phone,
              cpf: digits(customer?.document),
              first_name: firstName,
              last_name: lastName,
              country: "br",
              external_id: providerOrderId,
            },
            custom_data: {
              currency: "BRL",
              value: netValueFromCents(amountCents),
              content_type: "product",
              content_ids: [providerOrderId],
              num_items: 1,
            },
          };

          const capiRes = await fetch(capiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify(capiPayload),
          });
          const capiText = await capiRes.text();
          console.log("Purchase CAPI sent (unmatched order)", { provider_order_id: providerOrderId, ok: capiRes.ok, response: capiText.slice(0, 500) });
        } catch (e) {
          console.error("Purchase CAPI exception (unmatched)", e);
        }
      }

      // Fire UTMify for unmatched orders
      try {
        const utmifyStatusUnmatched = isConfirmedPaid ? "paid" : "refunded";
        // Se já existe um pedido nosso com esse e-mail/CPF nos últimos 15 dias,
        // a UTMify já conhece a venda pelo NOSSO id (create-order registrou o
        // waiting_payment). Reusar esse id evita criar uma segunda venda lá — e
        // reaproveitamos os UTMs desse pedido, senão a venda entraria na UTMify
        // sem campanha (aparecendo como "direta").
        let utmifyOrderId = providerOrderId;
        let tracking = {
          src: null as string | null, sck: null as string | null,
          utm_source: null as string | null, utm_medium: null as string | null,
          utm_campaign: null as string | null, utm_term: null as string | null,
          utm_content: null as string | null,
        };
        {
          const email = payload.order?.customer?.email?.toLowerCase().trim();
          const cpf = digits(payload.order?.customer?.document);
          if (email || cpf) {
            const q = supabase
              .from("orders")
              .select("id, src, sck, utm_source, utm_medium, utm_campaign, utm_term, utm_content")
              .gte("created_at", new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString())
              .order("created_at", { ascending: false })
              .limit(1);
            if (email) q.eq("customer_email", email);
            if (cpf) q.eq("customer_cpf", cpf);
            const { data: prev } = await q.maybeSingle();
            if (prev?.id) {
              utmifyOrderId = prev.id as string;
              tracking = {
                src: prev.src ?? null, sck: prev.sck ?? null,
                utm_source: prev.utm_source ?? null, utm_medium: prev.utm_medium ?? null,
                utm_campaign: prev.utm_campaign ?? null, utm_term: prev.utm_term ?? null,
                utm_content: prev.utm_content ?? null,
              };
            }
          }
        }
        // Reserva por chave: retries do gateway não reenviam o mesmo evento.
        const claimedUnmatched = await claimUtmifyKey(
          supabase,
          `fruitfy-unmatched:${utmifyStatusUnmatched}:${utmifyOrderId}`,
        );
        const UTMIFY_API_TOKEN = claimedUnmatched ? await getConfig("UTMIFY_API_TOKEN") : null;
        if (UTMIFY_API_TOKEN) {
          const utmifyStatus = utmifyStatusUnmatched;
          const utmifyPayload = {
            orderId: utmifyOrderId,
            platform: "BeautyFlash",
            paymentMethod: "pix",
            status: utmifyStatus,
            createdAt: utmifyDate(),
            ...(utmifyStatus === "paid" ? { approvedDate: utmifyDate() } : {}),
            ...(utmifyStatus === "refunded" ? { refundedDate: utmifyDate() } : {}),
            customer: {
              name: customer?.name,
              email: customer?.email,
              phone: customer?.phone,
              document: digits(customer?.document),
            },
            products: [{
              id: productName,
              name: productName,
              planId: productName,
              planName: productName,
              quantity: 1,
              priceInCents: amountCents,
            }],
            trackingParameters: utmifyTracking(tracking),
            commission: utmifyCommission(amountCents),
          };


          const utmRes = await postUtmify(UTMIFY_API_TOKEN, utmifyPayload);
          console.log("UTMify sent (unmatched)", { provider_order_id: providerOrderId, status: utmifyStatus, ok: utmRes.ok });
        }
      } catch (e) {
        console.error("UTMify exception (unmatched)", e);
      }
    }

    return jsonResponse({ ok: true, ignored: "order not found", events_fired: isConfirmedPaid || webhookEvent === "order_refunded" });
  }

  const event = payload.event;

  // Update order status
  let newStatus = order.status;
  const isConfirmedPaid = isConfirmedPaidPayload(payload);

  if (isConfirmedPaid) newStatus = "paid";
  else if (event === "order_canceled") newStatus = "canceled";
  else if (event === "order_refunded") newStatus = "refunded";
  else if (event === "order_waiting_payment" || event === "order_generated") {
    if (order.status === "pending") newStatus = "waiting_payment";
  }

  if (newStatus !== order.status) {
    const { error: updateError } = await supabase
      .from("orders")
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    if (updateError) {
      console.error("order status persistence failed", { order_id: order.id });
      return jsonResponse({ error: "order update failed" }, 500);
    }
  }

  // Prioridade: confirmar por e-mail após salvar o pagamento, antes de Meta/UTMify.
  // Falha de envio não desfaz o PIX; sem marca de envio, o retry pode recuperar.
  if (isConfirmedPaid) {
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

  // On payment, fire Meta CAPI Purchase (deduped: only once).
  // Roda em background: o POST no CAPI levava 2–4s e empurrava o envio da UTMify
  // para depois. Os dois agora saem em paralelo, sem fila.
  const sendPurchaseCapi = async () => {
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
        source: "webhook",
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
          // Internal call: include service-role for any auth checks
          "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify(capiPayload),
      });

      if (capiRes.ok) {
        await supabase
          .from("orders")
          .update({ purchase_event_sent_at: new Date().toISOString() })
          .eq("id", order.id);
        console.log("Purchase CAPI sent", { order_id: order.id });
      } else {
        const t = await capiRes.text();
        await releasePurchaseEvent(supabase, order.id);
        console.error("Purchase CAPI failed", capiRes.status, t);
      }
    } catch (e) {
      await releasePurchaseEvent(supabase, order.id);
      console.error("Purchase CAPI exception", e);
    }
  };

  if (isConfirmedPaid && await claimPurchaseEvent(supabase, order.id)) {
    const bgCapi = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (bgCapi?.waitUntil) bgCapi.waitUntil(sendPurchaseCapi());
    else void sendPurchaseCapi();
  }

  // Send order events to UTMify ONLY when payment is confirmed (paid) or after-paid corrections.
  // We do NOT send waiting_payment events to keep the dashboard clean.
  const utmifyStatusMap: Record<string, string> = {
    ...(isConfirmedPaid ? { order_paid: "paid" } : {}),
    order_refunded: "refunded",
  };
  const utmifyStatus = utmifyStatusMap[event ?? ""];

  if (utmifyStatus && !skipUtmify(order)) {
    // Reserva atômica: entregas concorrentes/retries do gateway não podem postar
    // a mesma venda duas vezes na UTMify.
    const claimed = utmifyStatus === "paid"
      ? await claimUtmifyPaid(supabase, order.id)
      : await claimUtmifyKey(supabase, `fruitfy:${utmifyStatus}:${order.id}`);
    if (!claimed) {
      console.log("UTMify event already sent, skipping", { order_id: order.id, status: utmifyStatus });
    } else {
      try {
        const UTMIFY_API_TOKEN = await getConfig("UTMIFY_API_TOKEN");
        if (!UTMIFY_API_TOKEN) {
          if (utmifyStatus === "paid") await releaseUtmifyPaid(supabase, order.id);
          console.error("UTMIFY_API_TOKEN not configured");
        } else {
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
            products: [
              {
                id: productName,
                name: productName,
                planId: productName,
                planName: productName,
                quantity: order.quantity,
                priceInCents: order.amount_cents,
              },
            ],
            trackingParameters: utmifyTracking(order),
            commission: utmifyCommission(order.amount_cents),
          };

          console.log("UTMify sending event", { order_id: order.id, status: utmifyStatus, product: productName });

          const utmRes = await postUtmify(UTMIFY_API_TOKEN, utmifyPayload);

          const utmText = await utmRes.text();
          if (utmRes.ok) {
            console.log("UTMify event sent OK", { order_id: order.id, status: utmifyStatus, response: utmText.slice(0, 500) });
          } else {
            // Falhou: devolve a reserva para uma próxima tentativa poder enviar.
            if (utmifyStatus === "paid") await releaseUtmifyPaid(supabase, order.id);
            console.error("UTMify event failed", { status: utmRes.status, utmifyStatus, body: utmText.slice(0, 1000) });
          }
        }
      } catch (e) {
        if (utmifyStatus === "paid") await releaseUtmifyPaid(supabase, order.id);
        console.error("UTMify exception", e);
      }

    }
  }



  return jsonResponse({ ok: true });
});
