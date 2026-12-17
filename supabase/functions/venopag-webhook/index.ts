import { legacyStoreClosed } from "../_shared/legacy-store.ts";
import { postUtmify } from "../_shared/utmify-http.ts";
// Edge function: venopag-webhook
// Receives VenoPag cashin/cashout webhooks and updates the local order.
// On paid (status "confirmed"), fires Meta CAPI Purchase and UTMify "paid".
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
  "Access-Control-Allow-Headers": "content-type, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface VenoPagWebhook {
  type?: string; // "cashin" | "cashout"
  status?: string; // "pending" | "confirmed" | "expired" | "completed" | "failed"
  amount?: number;
  fee?: number;
  request_number?: string;
  transaction_id?: string;
  e2e?: string;
  provider?: string;
  updated_at?: string;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let payload: VenoPagWebhook;
  let raw = "";
  try {
    raw = await req.text();
    payload = JSON.parse(raw) as VenoPagWebhook;
  } catch {
    return jsonResponse({ error: "invalid json" }, 400);
  }

  console.log("venopag-webhook received", {
    type: payload.type,
    status: payload.status,
    request_number: payload.request_number,
    transaction_id: payload.transaction_id,
  });

  if (payload.type && payload.type !== "cashin") {
    return jsonResponse({ ok: true, ignored: "non-cashin type" });
  }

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

  // Find local order: we store venopag request_number as provider_order_id
  let order: any = null;
  const lookupIds = [payload.request_number, payload.transaction_id].filter(Boolean) as string[];
  for (const id of lookupIds) {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("provider_order_id", id)
      .maybeSingle();
    if (data) { order = data; break; }
  }

  if (!order) {
    console.warn("venopag-webhook: order not found", { lookupIds });
    return jsonResponse({ ok: true, ignored: "order not found" });
  }

  const status = (payload.status || "").toLowerCase();
  const isPaid = status === "confirmed" || status === "completed" || status === "paid";
  const isFailed = status === "expired" || status === "failed" || status === "canceled";

  let newStatus = order.status;
  if (isPaid) newStatus = "paid";
  else if (isFailed) newStatus = "canceled";

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (newStatus !== order.status) updates.status = newStatus;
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
        source: "venopag-webhook",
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
        await supabase.from("orders").update({ purchase_event_sent_at: new Date().toISOString() }).eq("id", order.id);
      } else {
        await releasePurchaseEvent(supabase, order.id);
        console.error("Purchase CAPI failed", capiRes.status, await capiRes.text());
      }
    } catch (e) {
      await releasePurchaseEvent(supabase, order.id);
      console.error("Purchase CAPI exception", e);
    }
  }

  if (isPaid && !skipUtmify(order) && await claimUtmifyPaid(supabase, order.id)) {
    try {
      const UTMIFY_API_TOKEN = await getConfig("UTMIFY_API_TOKEN");
      if (!UTMIFY_API_TOKEN) {
          await releaseUtmifyPaid(supabase, order.id);
          throw new Error("UTMIFY_API_TOKEN not configured");
        }
        if (UTMIFY_API_TOKEN) {
          const productName = utmifyProductName(order);
        const feeCents = Math.round((payload.fee || 0) * 100);
        const utmifyPayload = {
          orderId: order.id,
          platform: "BeautyFlash",
          paymentMethod: "pix",
          status: "paid",
          createdAt: utmifyDate(order.created_at),
          approvedDate: utmifyDate(),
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
        if (utmRes.ok) {
          await supabase.from("orders").update({ utmify_purchase_sent_at: new Date().toISOString() }).eq("id", order.id);
        } else {
          await releaseUtmifyPaid(supabase, order.id);
          console.error("UTMify paid failed", utmRes.status, await utmRes.text());
        }
      }
    } catch (e) {
      if (isPaid) await releaseUtmifyPaid(supabase, order.id);
      console.error("UTMify exception", e);
    }
  }



  return jsonResponse({ ok: true });
});
