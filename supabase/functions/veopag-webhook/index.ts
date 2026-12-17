import { legacyStoreClosed } from "../_shared/legacy-store.ts";
import { postUtmify } from "../_shared/utmify-http.ts";
// Edge function: veopag-webhook
// Receives VeoPag deposit webhooks and:
//   - updates the local order status (COMPLETED -> paid, FAILED -> canceled)
//   - on paid, fires Meta CAPI Purchase (deduped by order.id) and UTMify "paid"
// VeoPag deposit payload reference:
// { type:"Deposit", external_id, transaction_id, status, amount, fee, payer_name, payer_cpf, ... }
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
  "Access-Control-Allow-Headers": "content-type, authorization, x-webhook-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface VeoPagDepositPayload {
  type?: string;
  external_id?: string;
  transaction_id?: string;
  txid?: string | null;
  end_to_end?: string | null;
  payer_name?: string | null;
  payer_cpf?: string | null;
  status?: string;
  amount?: number; // BRL
  fee?: number;
  updated_at?: string;
  error_code?: string;
  error_message?: string;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function digits(s: string | null | undefined): string {
  return (s || "").replace(/\D/g, "");
}

Deno.serve(async (req) => {
  // Loja fora do ar desde 16/12/2026: ver _shared/legacy-store.ts.
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let payload: VeoPagDepositPayload;
  let raw = "";
  try {
    raw = await req.text();
    payload = JSON.parse(raw) as VeoPagDepositPayload;
  } catch {
    return jsonResponse({ error: "invalid json" }, 400);
  }

  console.log("veopag-webhook received", {
    type: payload.type,
    status: payload.status,
    external_id: payload.external_id,
    transaction_id: payload.transaction_id,
  });

  // Only handle deposits here
  if (payload.type && payload.type !== "Deposit") {
    return jsonResponse({ ok: true, ignored: "non-deposit type" });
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

  // Find local order: external_id matches our order.id (we send it as external_id)
  let order: any = null;
  if (payload.external_id) {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("id", payload.external_id)
      .maybeSingle();
    order = data;
  }
  if (!order && payload.transaction_id) {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("provider_order_id", payload.transaction_id)
      .maybeSingle();
    order = data;
  }
  // Fallback (paridade com a Fruitfy): o provedor pode mandar um id diferente do
  // devolvido na criação do PIX. Casa pelo CPF/e-mail do pagador + valor exato.
  if (!order) {
    const amountCents = Math.round((Number(payload.amount) || 0) * 100);
    const cpf = digits(payload.payer_cpf);
    if (amountCents > 0 && cpf.length === 11) {
      const { data: matched } = await supabase
        .from("orders")
        .select("*")
        .in("status", ["pending", "waiting_payment"])
        .eq("amount_cents", amountCents)
        .eq("customer_cpf", cpf)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (matched) {
        order = matched;
        console.log("veopag-webhook: order vinculado por cpf/valor", {
          order_id: matched.id,
          transaction_id: payload.transaction_id,
          amount_cents: amountCents,
        });
      }
    }
  }

  if (!order) {
    console.warn("veopag-webhook: order not found", {
      external_id: payload.external_id,
      transaction_id: payload.transaction_id,
    });
    return jsonResponse({ ok: true, ignored: "order not found" });
  }

  const status = (payload.status || "").toUpperCase();
  const isPaid = status === "COMPLETED" || status === "PAID" || status === "APPROVED";
  const isFailed = status === "FAILED" || status === "CANCELED" || status === "EXPIRED";
  const isRefunded = status === "REFUNDED" || status === "CHARGEBACK";

  let newStatus = order.status;
  if (isPaid) newStatus = "paid";
  else if (isRefunded) newStatus = "refunded";
  else if (isFailed) newStatus = "canceled";
  else if (status === "PENDING" && order.status === "pending") newStatus = "waiting_payment";

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (newStatus !== order.status) updates.status = newStatus;
  if (payload.transaction_id && !order.provider_order_id) {
    updates.provider_order_id = payload.transaction_id;
  }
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

  // Fire Purchase events ONCE on paid.
  // Roda em background (paridade com a Fruitfy): o POST no CAPI leva 2–4s e não
  // deve atrasar o 200 do webhook nem empurrar o envio da UTMify para depois.
  const sendPurchaseCapi = async () => {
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
        source: "veopag-webhook",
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
  }
  };

  // UTMify paid (dedup by utmify_purchase_sent_at)
  const sendUtmify = async () => {
  if (isPaid && !skipUtmify(order) && await claimUtmifyPaid(supabase, order.id)) {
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
          status: "paid",
          createdAt: utmifyDate(order.created_at),
          approvedDate: utmifyDate(),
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
        const utmRes = await postUtmify(UTMIFY_API_TOKEN, utmifyPayload);
        const utmText = await utmRes.text();
        if (utmRes.ok) {
          await supabase
            .from("orders")
            .update({ utmify_purchase_sent_at: new Date().toISOString() })
            .eq("id", order.id);
          console.log("UTMify paid sent OK", { order_id: order.id, response: utmText.slice(0, 500) });
        } else {
          await releaseUtmifyPaid(supabase, order.id);
          console.error("UTMify paid failed", utmRes.status, utmText.slice(0, 1000));
        }
      }
    } catch (e) {
      if (isPaid) await releaseUtmifyPaid(supabase, order.id);
      console.error("UTMify exception", e);
    }
  }


  };

  const bg = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (bg?.waitUntil) {
    bg.waitUntil(sendPurchaseCapi());
    bg.waitUntil(sendUtmify());
  } else {
    await Promise.all([sendPurchaseCapi(), sendUtmify()]);
  }


  return jsonResponse({ ok: true });
});
