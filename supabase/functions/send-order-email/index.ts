import { maskEmail } from "../_shared/legacy-store.ts";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { canSendOrderConfirmation } from "../_shared/email-order-rules.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { emailHeaders } from "../_shared/email-headers.ts";
// Edge function: send-order-email
// Sends the order confirmation email via Twilio after PIX payment is confirmed.
// Idempotent — dedup by orders.confirmation_email_sent_at.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "../_shared/email-sender.ts";

/**
 * Marca, imagens e títulos vivem em um único módulo compartilhado para que
 * e-mail, rastreio e painel nunca divirjam (domínio errado / imagem quebrada).
 */
import {
  SITE_URL, OFFER_IMAGES, OFFER_TITLES,
  baseQuantity, isKitOrder, isSprayOrder, resolveOfferId, brushExtra, brushEmailImage, offerTitleWithColors } from "../_shared/shipping-brand.ts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

import {
  isKit, shipmentId, deliveryEstimate, maskCPF, buildHtml, buildText, buildSubject,
} from "../_shared/order-email-content.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!await authorizeEmailRequest(req)) return jsonResponse({ error: "Unauthorized" }, 401);

  if (!TWILIO_ENABLED) return jsonResponse({ ok: true, skipped: "email_disabled" });


  let body: { order_id?: string; force?: boolean; to_override?: string };
  try { body = await req.json(); } catch { return jsonResponse({ error: "invalid json" }, 400); }
  if (!body.order_id) return jsonResponse({ error: "order_id required" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", body.order_id)
    .maybeSingle();

  if (error || !order) return jsonResponse({ error: "order not found" }, 404);
  if (!canSendOrderConfirmation(order, Boolean(body.to_override))) return jsonResponse({ ok: true, skipped: "not_paid_or_test" });
  if (order.confirmation_email_sent_at && !body.force) {
    return jsonResponse({ ok: true, skipped: "already sent" });
  }
  if (!order.customer_email) return jsonResponse({ error: "no email" }, 400);

  const trackingCode = shipmentId(order).slice(0, 8).toUpperCase();
  const recipient = body.to_override || order.customer_email;

  const offerId = resolveOfferId(order);
  const res = await sendSiteEmail({
      from: FROM_EMAIL,
      to: [recipient],
      reply_to: REPLY_TO,
      subject: `${body.to_override ? "[TESTE — sem cobrança real] " : ""}${buildSubject(order)}`,
      html: buildHtml(order),
      text: buildText(order),
      headers: emailHeaders(order.id),
      tags: [
        { name: "type", value: "order_confirmation" },
        { name: "offer", value: offerId },
      ],
    });

  const responseBody = await res.text();
  if (!res.ok) {
    console.error("Twilio failed", res.status, responseBody);
    return jsonResponse({ error: "Twilio failed", status: res.status, details: responseBody }, 502);
  }

  if (!body.to_override) {
    await supabase
      .from("orders")
      .update({ confirmation_email_sent_at: new Date().toISOString() })
      .eq("id", order.id);
  }

  console.log("send-order-email OK", { order_id: order.id, to: maskEmail(recipient) });
  const accepted = JSON.parse(responseBody) as { operation_id?: string };
  return jsonResponse({ ok: true, provider: "twilio", operation_id: accepted.operation_id, tracking_code: trackingCode, sent_to: recipient });
});
