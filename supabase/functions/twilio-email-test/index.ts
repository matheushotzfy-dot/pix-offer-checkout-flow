import { maskEmail } from "../_shared/legacy-store.ts";
// Edge function: twilio-email-test
// Envia o MESMO e-mail de confirmação de pedido pela API de e-mail da Twilio,
// para validar entregabilidade sem alterar os registros dos envios de produção.
//
// Não marca o pedido como enviado (não toca em confirmation_email_sent_at) e
// não envia para o cliente: o destinatário precisa vir em to_override.
// Só a Go API chama esta função (comparação com LOVABLE_API_KEY).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { emailHeaders } from "../_shared/email-headers.ts";
import {
  isKit, shipmentId, buildHtml, buildText, buildSubject,
} from "../_shared/order-email-content.ts";
import { sendTwilioEmail } from "../_shared/twilio-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// O dono não tem mais acesso ao DNS de fastspress-rastreos.site, então o teste
// usa o domínio próprio dele, que pode ser autenticado na Twilio.
const DEFAULT_FROM_ADDRESS = "rastreio@guardachuvavip.com";
const DEFAULT_FROM_NAME = "Vivenpro";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (!lovableKey) return json({ error: "Server configuration error" }, 500);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token !== lovableKey) return json({ error: "Unauthorized" }, 401);

  let body: {
    order_id?: string;
    to_override?: string;
    from_address?: string;
    from_name?: string;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }

  if (!body.order_id) return json({ error: "order_id required" }, 400);
  if (!body.to_override) return json({ error: "to_override required" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", body.order_id)
    .maybeSingle();

  if (error || !order) return json({ error: "order not found" }, 404);

  const fromAddress = body.from_address || DEFAULT_FROM_ADDRESS;
  const fromName = body.from_name || DEFAULT_FROM_NAME;
  const trackingCode = shipmentId(order).slice(0, 8).toUpperCase();

  try {
    const operationId = await sendTwilioEmail({
      from: { address: fromAddress, name: fromName },
      to: [{ address: body.to_override, name: order.customer_name || undefined }],
      subject: buildSubject(order),
      html: buildHtml(order),
      text: buildText(order),
      headers: emailHeaders(`twilio_${order.id}`),
      tags: {
        type: "order_confirmation",
        provider: "twilio",
        kit: isKit(order) ? "1" : "0",
      },
    });

    console.log("twilio-email-test OK", { order_id: order.id, to: maskEmail(body.to_override), from: fromAddress });
    return json({
      ok: true,
      provider: "twilio",
      operation_id: operationId,
      tracking_code: trackingCode,
      sent_to: body.to_override,
      from: `${fromName} <${fromAddress}>`,
    });
  } catch (err) {
    const details = err instanceof Error ? err.message : String(err);
    console.error("twilio-email-test failed", { order_id: order.id, details });
    return json({ error: "twilio send failed", details }, 502);
  }
});
