// Edge function: get-order
// Returns order data when caller provides valid order_id + access_token.
// This avoids exposing all orders via RLS while allowing the PIX page to display order info.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let body: { order_id?: string; access_token?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  if (!body.order_id || !body.access_token) {
    return jsonResponse({ error: "order_id and access_token required" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: order, error } = await supabase
    .from("orders")
    .select("id, offer_type, quantity, amount_cents, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, upsell_kit5, upsell_kit5_flash, upsell_spray, brush_units, brush_cents, brush_mode, colors, postsell_kit, postsell_spray, parent_order_id, customer_name, customer_email, address_street, address_number, address_neighborhood, address_city, address_state, cep, pix_code, pix_qr_image, status, created_at")
    .eq("id", body.order_id)
    .eq("access_token", body.access_token)
    .maybeSingle();

  if (error) return jsonResponse({ error: "Não conseguimos consultar seu pedido agora. Tente novamente." }, 503);
  if (!order) return jsonResponse({ error: "Pedido não encontrado" }, 404);

  // Kit Casa Seca (oferta pós-pagamento): a página de obrigado precisa saber
  // se o cliente adicionou o kit e se ele já foi pago, para exibir tudo certo.
  let kit: { id: string; status: string; amount_cents: number } | null = null;
  if (!order.postsell_kit) {
    const { data: child } = await supabase
      .from("orders")
      .select("id, status, amount_cents")
      .eq("parent_order_id", order.id)
      .or("postsell_kit.eq.true,postsell_spray.eq.true")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (child) kit = child as { id: string; status: string; amount_cents: number };
  }

  return jsonResponse({ ...order, kit });
});
