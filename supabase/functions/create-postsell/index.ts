// Edge function: create-postsell
//
// Oferta pós-pagamento ("Oferta complementar", R$ 19,99), oferecida
// apenas a quem comprou o Kit Ritual na oferta relâmpago de R$ 19,99. É criada como um pedido
// NOVO, filho do pedido original já pago, para que:
//   - o PIX seja independente (o cliente já pagou o primeiro);
//   - o rastreio continue no pedido pai (mesmo frete, mesma remessa);
//   - o Meta/UTMify recebam a receita incremental corretamente.
//
// Nunca cria mais de um kit por pedido pai: se já existir um filho pendente,
// devolvemos o mesmo PIX (idempotência).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { logServerError } from "../_shared/log-error.ts";
import { utmifyDate } from "../_shared/utmify-date.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { utmifyCommission } from "../_shared/utmify-fee.ts";
import { skipUtmify } from "../_shared/test-order.ts";
import { utmifyTracking } from "../_shared/utmify-tracking.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** Oferta complementar na oferta pós-pagamento. */
const KIT_PRICE_CENTS = 1999;

/** Oferta pós-venda desligada junto com os order bumps (ver create-order). */
const ORDER_BUMPS_ENABLED = false;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Fechada por padrão; só reabre se o segredo STORE_CHECKOUT_OPEN for criado (os testes do código preservado o definem).
const STORE_CHECKOUT_CLOSED = !Deno.env.get("STORE_CHECKOUT_OPEN");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // A loja saiu do ar em 16/12/2026: este projeto agora é a plataforma de rastreio.
  // O código abaixo fica preservado; novos pedidos da loja antiga são recusados.
  if (STORE_CHECKOUT_CLOSED) {
    return new Response(JSON.stringify({ error: "Loja encerrada. Novos pedidos não são aceitos." }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  if (!ORDER_BUMPS_ENABLED) return jsonResponse({ error: "Oferta indisponível" }, 410);

  let body: { order_id?: string; access_token?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  if (!body.order_id || !body.access_token) {
    return jsonResponse({ error: "order_id e access_token são obrigatórios" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1) Autentica pelo par (id, access_token) do pedido pai.
  const { data: parent, error: parentErr } = await supabase
    .from("orders")
    .select(
      "id, status, postsell_kit, postsell_spray, upsell_kit, upsell_kit_flash, customer_name, customer_email, customer_cpf, customer_phone, cep, address_street, address_number, address_complement, address_neighborhood, address_city, address_state, fbp, fbc, client_ip, user_agent, source_url, utm_source, utm_medium, utm_campaign, utm_term, utm_content, src, sck",
    )
    .eq("id", body.order_id)
    .eq("access_token", body.access_token)
    .maybeSingle();

  if (parentErr || !parent) return jsonResponse({ error: "Pedido não encontrado" }, 404);
  if (parent.postsell_kit || parent.postsell_spray) {
    return jsonResponse({ error: "Pedido inválido para esta oferta" }, 400);
  }
  // Regra do funil: o Spray só é ofertado depois do pagamento para quem levou o
  // Kit Ritual na oferta relâmpago de R$ 19,99. Quem já viu o Spray antes do
  // PIX (porque aceitou o kit no checkout) não vê de novo.
  if (!parent.upsell_kit_flash) {
    return jsonResponse({ error: "Pedido inválido para esta oferta" }, 400);
  }
  if (parent.upsell_spray) {
    return jsonResponse({ error: "Você já tem este item no seu pedido" }, 400);
  }

  // 2) Já existe um kit para este pedido? Devolve o mesmo PIX.
  const { data: existing } = await supabase
    .from("orders")
    .select("id, access_token, pix_code, pix_qr_image, status")
    .eq("parent_order_id", parent.id)
    .eq("postsell_spray", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let kit: { id: string; access_token: string } | null = null;

  if (existing) {
    if (existing.pix_code) {
      return jsonResponse({
        order_id: existing.id,
        access_token: existing.access_token,
        pix_code: existing.pix_code,
        pix_qr_image: existing.pix_qr_image,
        status: existing.status,
        reused: true,
      });
    }
    kit = { id: existing.id, access_token: existing.access_token };
  }

  if (!kit) {
    const { data: created, error } = await supabase
      .from("orders")
      .insert({
        offer_type: "spray",
        quantity: 1,
        amount_cents: KIT_PRICE_CENTS,
        postsell_spray: true,
        parent_order_id: parent.id,
        shipping_method: "free",
        customer_name: parent.customer_name,
        customer_email: parent.customer_email,
        customer_cpf: parent.customer_cpf,
        customer_phone: parent.customer_phone,
        cep: parent.cep,
        address_street: parent.address_street,
        address_number: parent.address_number,
        address_complement: parent.address_complement,
        address_neighborhood: parent.address_neighborhood,
        address_city: parent.address_city,
        address_state: parent.address_state,
        fbp: parent.fbp,
        fbc: parent.fbc,
        client_ip: parent.client_ip,
        user_agent: parent.user_agent,
        source_url: parent.source_url,
        utm_source: parent.utm_source,
        utm_medium: parent.utm_medium,
        utm_campaign: parent.utm_campaign,
        utm_term: parent.utm_term,
        utm_content: parent.utm_content,
        src: parent.src,
        sck: parent.sck,
        visitor_id: parent.visitor_id,
        is_test: parent.is_test ?? false,
      })
      .select("id, access_token")
      .single();

    if (error || !created) {
      await logServerError(supabase, {
        source: "create-postsell",
        scope: "kit_insert_failed",
        message: (error as { message?: string } | null)?.message ?? "Falha ao criar pedido do kit",
        order_id: parent.id,
      });
      return jsonResponse({ error: "Falha ao criar pedido" }, 500);
    }
    kit = created as { id: string; access_token: string };
  }

  // 3) Gera o PIX do kit.
  try {
    const pixRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/generate-pix`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({ order_id: kit.id }),
    });
    const pixData = await pixRes.json();
    if (!pixRes.ok || !pixData?.pix_code) {
      await logServerError(supabase, {
        source: "create-postsell",
        scope: "pix_generate_failed",
        message: (pixData as { error?: string })?.error ?? "Falha ao gerar PIX do kit",
        order_id: kit.id,
        details: pixData,
      });
      return jsonResponse({ error: "Falha ao gerar PIX", details: pixData }, 502);
    }

    // 4) UTMify: registra o kit como "waiting_payment" com os UTMs do pedido pai.
    //
    // Por que isto é obrigatório: a UTMify só atribui a venda à campanha se o
    // pedido já existir lá como pendente ANTES do "paid". Sem este passo, o kit
    // pós-PIX chegava direto como "paid" pelo webhook e entrava sem campanha
    // (aparecia como venda "direta" no dashboard).
    const sendUtmifyWaiting = async () => {
      try {
        if (skipUtmify(kit as { is_test?: boolean | null; customer_email?: string | null })) return;
        const { data: fresh } = await supabase
          .from("orders")
          .select("utmify_waiting_sent_at")
          .eq("id", kit!.id)
          .maybeSingle();
        if ((fresh as { utmify_waiting_sent_at?: string | null } | null)?.utmify_waiting_sent_at) return;

        const { data: cfg } = await supabase
          .from("configurations")
          .select("value")
          .eq("key", "UTMIFY_API_TOKEN")
          .maybeSingle();
        const token = (cfg as { value?: string } | null)?.value || Deno.env.get("UTMIFY_API_TOKEN");
        if (!token) return;

        const sku = utmifyProductName({ offer_type: "spray" });
        const res = await fetch("https://api.utmify.com.br/api-credentials/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-api-token": token },
          body: JSON.stringify({
            orderId: kit!.id,
            platform: "BeautyFlash",
            paymentMethod: "pix",
            status: "waiting_payment",
            createdAt: utmifyDate(),
            approvedDate: null,
            customer: {
              name: parent.customer_name,
              email: parent.customer_email,
              phone: parent.customer_phone,
              document: String(parent.customer_cpf || "").replace(/\D/g, ""),
            },
            products: [{
              id: sku, name: sku, planId: sku, planName: sku,
              quantity: 1, priceInCents: KIT_PRICE_CENTS,
            }],
            trackingParameters: utmifyTracking(parent),
            commission: utmifyCommission(KIT_PRICE_CENTS),
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          await supabase
            .from("orders")
            .update({ utmify_waiting_sent_at: new Date().toISOString() })
            .eq("id", kit!.id);
        } else {
          console.error("UTMify kit waiting failed", res.status, (await res.text()).slice(0, 300));
        }
      } catch (e) {
        console.error("UTMify kit waiting exception", e);
      }
    };
    const bg = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (bg?.waitUntil) bg.waitUntil(sendUtmifyWaiting());
    else void sendUtmifyWaiting();

    return jsonResponse({
      order_id: kit.id,
      access_token: kit.access_token,
      pix_code: pixData.pix_code,
      pix_qr_image: pixData.pix_qr_image,
      status: "pending",
    });

  } catch (e) {
    console.error("create-postsell pix exception", e);
    return jsonResponse({ error: "Falha ao gerar PIX do kit" }, 500);
  }
});
