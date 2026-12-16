import { postUtmify } from "../_shared/utmify-http.ts";
// Edge function: create-order
// Creates an order and generates PIX in one atomic server-side call.
// Returns order_id, access_token, pix_code, pix_qr_image.
import { utmifyDate } from "../_shared/utmify-date.ts";
import { BRUSH_MODES, brushLine, type BrushMode } from "../_shared/brush-pricing.ts";
import { UMBRELLA_BUMP_ID, LEGACY_UMBRELLA_BUMP_ID, UMBRELLA_BUMP_UNITS, UMBRELLA_BUMP_CENTS, UMBRELLA_FLASH_CENTS, UMBRELLA5_BUMP_UNITS, UMBRELLA5_BUMP_CENTS, UMBRELLA5_FLASH_CENTS, umbrellaOrderColors } from "../_shared/umbrella-bump.ts";
import { utmifyProductName } from "../_shared/utmify-product.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { logServerError } from "../_shared/log-error.ts";
import { detectFakeCustomer } from "../_shared/fake-guard.ts";
import { utmifyCommission } from "../_shared/utmify-fee.ts";
import { isTestOrder, skipUtmify } from "../_shared/test-order.ts";
import { cleanUtmValue, utmifyTracking } from "../_shared/utmify-tracking.ts";
import { normalizeBrazilState } from "../_shared/brazil-state.ts";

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

interface OrderPayload {
  offer_type: string;
  quantity: number;
  amount_cents: number;
  upsell_bottle?: boolean;
  upsell_clarinha?: boolean;
  upsell_kit?: boolean;
  kit_offer_id?: string;
  upsell_kit_flash?: boolean;
  /** Kit de 5 estampados (R$ 49,99 no checkout, R$ 29,99 na relâmpago). */
  upsell_kit5?: boolean;
  upsell_kit5_flash?: boolean;
  upsell_spray?: boolean;
  /** Escova lingual: none | bump | bump_flash | single | single_flash. */
  brush_mode?: string;
  /** Cor de cada guarda-chuva (uma por unidade). Validada e completada aqui. */
  colors?: unknown;
  customer_name: string;
  customer_email: string;
  customer_cpf: string;
  customer_phone: string;
  cep: string;
  address_street: string;
  address_number: string;
  address_complement?: string | null;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
  fbp?: string | null;
  fbc?: string | null;
  user_agent?: string | null;
  source_url?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_term?: string | null;
  utm_content?: string | null;
  src?: string | null;
  sck?: string | null;
  /** Id estável do navegador — vira `external_id` nos eventos do Meta. */
  visitor_id?: string | null;
  /** Navegação com `?test=1`: pedido não entra na UTMify. */
  is_test?: boolean | null;
}

/**
 * Vivenpro: guarda-chuva dobrável com cabo gancho.
 * single = 1 un. · duo = 2 un. · trio = 3 un. · mega = 5 un.
 * Preços espelham src/data/product.ts e _shared/shipping-brand.ts.
 */
const VALID_OFFERS = ["single", "duo", "trio", "mega"];
const LEGACY_OFFER_ALIASES: Record<string, string> = {};
const OFFER_DEFS: Record<string, { quantity: number; priceCents: number }> = {
  single: { quantity: 1, priceCents: 1999 },
  duo: { quantity: 2, priceCents: 2999 },
  trio: { quantity: 3, priceCents: 3999 },
  mega: { quantity: 5, priceCents: 4999 },
};

/**
 * Order bumps (frasco extra, kit, oferta relâmpago e pós-venda) desligados
 * enquanto o dono escolhe o novo produto. Mesmo que um navegador antigo envie
 * os campos, o servidor ignora: o cliente paga só o kit escolhido + frete.
 * Para reativar, volte para `true` aqui e em `ORDER_BUMPS_ENABLED` de src/data/product.ts.
 */
const ORDER_BUMPS_ENABLED = false;
/** Kit Casa Seca ligado sozinho. Espelha `KIT_BUMP_ENABLED` de src/data/product.ts. */
const KIT_BUMP_ENABLED = true;

const UPSELL_BOTTLE_CENTS = 1499;
// Valor histórico mantido apenas para compatibilidade de pedidos antigos.
const UPSELL_CLARINHA_CENTS = 1999;
/** Kit Casa Seca no order bump da tela de dados. */
const UPSELL_KIT_CENTS = UMBRELLA_BUMP_CENTS;
/** Mesmo kit na oferta relâmpago exibida depois de "Gerar PIX". */
const UPSELL_KIT_FLASH_CENTS = UMBRELLA_FLASH_CENTS;
/** Oferta Dois: Oferta complementar. */
const UPSELL_SPRAY_CENTS = 1999;

/**
 * Escova lingual do produto anterior (item extra + relâmpago) — DESLIGADA.
 * Espelha `BRUSH_OFFERS_ENABLED` de src/data/product.ts.
 */
const BRUSH_OFFERS_ENABLED = false;

const VALID_SHIPPING_CENTS = [0, 399, 1290];
function normalizeState(value: unknown) {
  return normalizeBrazilState(value) || "SP";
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

  let body: OrderPayload;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  // Treat optional address values consistently with the form, including old tabs.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Dados do pedido inválidos" }, 400);
  }
  const requiredFields = ["customer_name", "customer_email", "customer_cpf", "customer_phone", "address_street", "address_neighborhood", "address_city"] as const;
  const missing = requiredFields.filter(field => typeof body[field] !== "string" || !body[field].trim());
  if (missing.length) return jsonResponse({ error: "Confira os dados do cliente e endereço", fields: missing }, 400);
  body.cep = typeof body.cep === "string" ? body.cep : "";
  body.address_number = typeof body.address_number === "string" && body.address_number.trim() ? body.address_number.trim() : "S/N";
  body.address_state = typeof body.address_state === "string" ? body.address_state : "";
  body.address_complement = typeof body.address_complement === "string" ? body.address_complement : null;
  const phone = body.customer_phone.replace(/\D/g, "");
  body.customer_phone = (phone.length === 12 || phone.length === 13) && phone.startsWith("55") ? phone.slice(2) : phone;
  if (typeof body.offer_type === "string" && LEGACY_OFFER_ALIASES[body.offer_type]) {
    body.offer_type = LEGACY_OFFER_ALIASES[body.offer_type];
  }
  if (!VALID_OFFERS.includes(body.offer_type)) {
    return jsonResponse({ error: "Oferta inválida" }, 400);
  }
  const offerDef = OFFER_DEFS[body.offer_type];
  if (!ORDER_BUMPS_ENABLED) {
    body.upsell_bottle = false;
    if (!KIT_BUMP_ENABLED) {
      body.upsell_kit = false;
      body.upsell_kit_flash = false;
      body.upsell_kit5 = false;
      body.upsell_kit5_flash = false;
    }
    body.upsell_spray = false;
  }
  const hasUpsell = body.upsell_bottle === true;
  // Quantidade: derivada da oferta no servidor. Um bundle antigo em cache pode
  // mandar outro número — corrigimos em vez de recusar a venda.
  const hasUmbrellaExtra = body.upsell_kit === true && [UMBRELLA_BUMP_ID, LEGACY_UMBRELLA_BUMP_ID].includes(body.kit_offer_id ?? "");
  const expectedQuantity = offerDef.quantity + (hasUpsell ? 1 : 0) + (hasUmbrellaExtra ? UMBRELLA_BUMP_UNITS : 0) + (body.upsell_kit5 === true ? UMBRELLA5_BUMP_UNITS : 0);
  body.quantity = expectedQuantity;

  // Oferta antiga (Banana & Mel) segue desativada; o Kit Ritual e o Spray
  // Firminha são as ofertas vigentes e têm preço fixado aqui no servidor.
  const hasBanana = false;
  const hasKit = body.upsell_kit === true;
  const kitIsFlash = hasKit && body.upsell_kit_flash === true;
  const hasKit5 = body.upsell_kit5 === true;
  const kit5IsFlash = hasKit5 && body.upsell_kit5_flash === true;
  const hasSpray = body.upsell_spray === true;
  body.upsell_clarinha = false;
  body.upsell_kit = hasKit;
  // Escova: preço recalculado aqui pela quantidade; o navegador só diz o modo.
  const requestedBrushMode = (BRUSH_OFFERS_ENABLED && BRUSH_MODES.includes(body.brush_mode as BrushMode))
    ? body.brush_mode as BrushMode
    : "none";
  // Com a escova desligada o pedido nunca leva escova (e o kit de 5 não tem tabela de escova).
  const brush = BRUSH_OFFERS_ENABLED
    ? brushLine(offerDef.quantity, requestedBrushMode)
    : { mode: "none" as BrushMode, units: 0, cents: 0 };
  // Uma cor válida por unidade (preto, branco, rosa claro, azul claro, azul escuro).
  const colors = umbrellaOrderColors(body.colors, offerDef.quantity, hasUmbrellaExtra, body.kit_offer_id, hasKit5);
  if (!brush) {
    return jsonResponse({ error: "Combinação de escova inválida para esta oferta" }, 400);
  }
  const upsellCents =
    brush.cents +
    (hasUpsell ? UPSELL_BOTTLE_CENTS : 0) +
    (hasBanana ? UPSELL_CLARINHA_CENTS : 0) +
    (hasKit ? (kitIsFlash ? UPSELL_KIT_FLASH_CENTS : UPSELL_KIT_CENTS) : 0) +
    (hasKit5 ? (kit5IsFlash ? UMBRELLA5_FLASH_CENTS : UMBRELLA5_BUMP_CENTS) : 0) +
    (hasSpray ? UPSELL_SPRAY_CENTS : 0);
  // Valor: NUNCA rejeitamos a venda por divergência de preço.
  // Quem está com a página aberta desde antes de uma troca de preço envia o
  // total antigo; antes isso virava 400 "Valor inválido" e o botão de comprar
  // simplesmente não funcionava. Agora reprecificamos no servidor pelo preço
  // vigente, escolhendo o frete mais próximo do que o cliente enviou.
  const validTotals = VALID_SHIPPING_CENTS.map((shipping) => offerDef.priceCents + upsellCents + shipping);
  let amountCents = Number.isInteger(body.amount_cents) ? body.amount_cents : NaN;
  let shippingCents: number;

  if (Number.isInteger(amountCents) && validTotals.includes(amountCents)) {
    shippingCents = amountCents - offerDef.priceCents - upsellCents;
  } else {
    const rest = Number.isInteger(amountCents) ? amountCents - upsellCents : offerDef.priceCents;
    // Frete cujo "preço implícito" fica mais perto do preço vigente da oferta.
    shippingCents = VALID_SHIPPING_CENTS.reduce((best, s) =>
      Math.abs(rest - s - offerDef.priceCents) < Math.abs(rest - best - offerDef.priceCents) ? s : best,
      VALID_SHIPPING_CENTS[0],
    );
    amountCents = offerDef.priceCents + upsellCents + shippingCents;
  }
  const repricedFrom = body.amount_cents !== amountCents ? body.amount_cents : null;
  body.amount_cents = amountCents;

  const addressState = normalizeState(body.address_state);
  const shippingMethod = shippingCents === 1290 ? "sedex" : shippingCents === 399 ? "pac" : "free";


  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (repricedFrom !== null) {
    void logServerError(supabase, {
      source: "server",
      scope: "create-order/reprice",
      severity: "info",
      message: `Total recalculado no servidor (bundle antigo): ${repricedFrom} -> ${amountCents}`,
      details: { offer_type: body.offer_type, sent: repricedFrom, charged: amountCents, shipping: shippingMethod },
    });
  }

  // Capture client IP from forwarded headers for Meta CAPI match quality.
  // Ordem de preferência: cf-connecting-ip (IP real da conexão do visitante,
  // não spoofável pelo cliente) > primeiro hop do x-forwarded-for.
  const fwd = req.headers.get("x-forwarded-for") || "";
  const clientIp =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    fwd.split(",")[0].trim() ||
    null;

  // ---- Detector de dados falsos: MODO OBSERVAÇÃO (nunca bloqueia) ----
  // Decisão deliberada: com campanhas escaladas, um único falso positivo custa
  // mais que todo o prejuízo da clonagem. Portanto o pedido SEMPRE segue para o
  // PIX; aqui apenas registramos o sinal no painel de erros como informativo.
  // Pedido de teste: sinalizado pelo site (`?test=1`) ou pelos nossos padrões de
  // dados fictícios. Ele existe normalmente (gera PIX), mas fica fora da UTMify.
  const isTestRequest = body.is_test === true
    || /[?&]test=1\b/.test(body.source_url ?? "")
    || isTestOrder({ customer_email: body.customer_email });

  const fakeCheck = detectFakeCustomer({
    name: body.customer_name,
    email: body.customer_email,
    cpf: body.customer_cpf,
    phone: body.customer_phone,
  });
  if (fakeCheck.blocked) {
    logServerError(supabase, {
      source: "server",
      scope: "create-order/fake-signal",
      severity: "info",
      message: `Sinal de dados de teste (pedido NÃO bloqueado): ${fakeCheck.reason}`,
      details: {
        reason: fakeCheck.reason,
        email: body.customer_email,
        client_ip: clientIp,
        user_agent: body.user_agent ?? null,
        source_url: body.source_url ?? null,
      },
    }).catch(() => {});
  }



  // ---- Idempotência ----
  // Cliques repetidos no botão e os retries do front (timeout de rede) estavam
  // criando um pedido novo a cada tentativa. A chave é derivada do conteúdo do
  // pedido: mesma pessoa + mesma oferta + mesmo valor dentro de 30 minutos
  // reutiliza o pedido já criado em vez de duplicar.
  const cpfDigits = body.customer_cpf.replace(/\D/g, "");
  const fingerprintSource = [
    body.customer_email.trim().toLowerCase(),
    cpfDigits,
    body.offer_type,
    String(expectedQuantity),
    String(hasUpsell),
    String(hasBanana),
    String(hasKit),
    String(kitIsFlash),
    String(hasKit5),
    String(kit5IsFlash),
    String(hasSpray),
    brush.mode,
    colors.join(","),
    String(body.amount_cents),
    body.cep.replace(/\D/g, ""),
    body.address_number.trim(),
    body.address_street.trim().toLowerCase(),
    body.address_neighborhood.trim().toLowerCase(),
    body.address_city.trim().toLowerCase(),
    addressState,
    body.customer_phone,
    body.customer_name.trim(),
  ].join("|");
  const fingerprintBytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fingerprintSource),
  );
  const idempotencyKey = Array.from(new Uint8Array(fingerprintBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  type ExistingOrder = {
    id: string;
    access_token: string;
    pix_code: string | null;
    pix_qr_image: string | null;
    amount_cents: number;
  };

  const { data: existing } = await supabase
    .from("orders")
    .select("id, access_token, pix_code, pix_qr_image, amount_cents")
    .eq("idempotency_key", idempotencyKey)
    // Só reaproveita pedido ainda aguardando pagamento: se a pessoa já pagou e
    // quer comprar de novo no mesmo instante, ela recebe um PIX novo (nunca
    // devolvemos um código já pago/expirado, isso mataria a recompra).
    .in("status", ["pending", "waiting_payment"])
    .gte("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<ExistingOrder>();

  let order: { id: string; access_token: string } | null = null;

  if (existing) {
    // Já tem PIX válido: devolve o mesmo, sem criar nada novo.
    if (existing.pix_code) {
      return jsonResponse({
        order_id: existing.id,
        access_token: existing.access_token,
        pix_code: existing.pix_code,
        pix_qr_image: existing.pix_qr_image,
        amount_cents: existing.amount_cents,
        reused: true,
      });
    }
    // Pedido existe mas o PIX falhou antes: reaproveita e tenta gerar de novo.
    order = { id: existing.id, access_token: existing.access_token };
  }

  // Fallback de atribuição: se o cliente chegou sem UTM mas tem `_fbc`, o clique
  // veio de um anúncio do Meta (o `_fbc` só nasce quando existe `fbclid` na URL).
  // Sem isto a venda entra na UTMify como "direto" e não aparece na campanha.
  //
  // Importante: o checkout às vezes envia string vazia ("") em vez de null, e o
  // operador `??` não trata "" como ausente — era por isso que o fallback nunca
  // era aplicado. `clean()` normaliza "" / espaços para null antes de decidir.
  const rawUtm = {
    utm_source: cleanUtmValue(body.utm_source),
    utm_medium: cleanUtmValue(body.utm_medium),
    utm_campaign: cleanUtmValue(body.utm_campaign),
    utm_term: cleanUtmValue(body.utm_term),
    utm_content: cleanUtmValue(body.utm_content),
  };
  const hasAnyUtm = Object.values(rawUtm).some(Boolean);
  const fromMetaClick = Boolean(cleanUtmValue(body.fbc)) || /[?&]fbclid=/i.test(body.source_url ?? "") || rawUtm.utm_source?.toLowerCase() === "fb";
  const utm = {
    ...rawUtm,
    utm_source: rawUtm.utm_source ?? (fromMetaClick ? "FB" : null),
    utm_campaign: rawUtm.utm_campaign ?? (!hasAnyUtm && fromMetaClick ? "sem-utm|fbclid" : null),
    src: cleanUtmValue(body.src),
    sck: cleanUtmValue(body.sck),
  };


  if (!order) {

    const orderPayload = {
      offer_type: body.offer_type,
      quantity: expectedQuantity,
      upsell_bottle: hasUpsell,
      upsell_clarinha: hasBanana,
      upsell_kit: hasKit,
      upsell_kit_flash: kitIsFlash,
      upsell_kit5: hasKit5,
      upsell_kit5_flash: kit5IsFlash,
      upsell_spray: hasSpray,
      brush_units: brush.units,
      brush_cents: brush.cents,
      brush_mode: brush.mode,
      colors,
      amount_cents: body.amount_cents,
      idempotency_key: idempotencyKey,
      customer_name: body.customer_name.trim(),
      customer_email: body.customer_email.trim().toLowerCase(),
      customer_cpf: cpfDigits,
      customer_phone: body.customer_phone.replace(/\D/g, ""),
      cep: body.cep.replace(/\D/g, ""),
      address_street: body.address_street.trim(),
      address_number: body.address_number.trim(),
      address_complement: body.address_complement?.trim() || null,
      address_neighborhood: body.address_neighborhood.trim(),
      address_city: body.address_city.trim(),
      address_state: addressState,
      shipping_method: shippingMethod,
      fbp: body.fbp ?? null,
      fbc: body.fbc ?? null,
      client_ip: clientIp,
      user_agent: body.user_agent ?? null,
      source_url: body.source_url ?? null,
      visitor_id: body.visitor_id ?? null,
      is_test: isTestRequest,
      ...utm,
    };

    // Transient infra failures (Cloudflare 5xx / origin restarts) must not kill a
    // checkout: retry the insert a few times with short backoff before giving up.
    let created: { id: string; access_token: string } | null = null;
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= 4; attempt++) {
      const { data, error } = await supabase
        .from("orders")
        .insert(orderPayload)
        .select("id, access_token")
        .single();

      if (data && !error) {
        created = data as { id: string; access_token: string };
        break;
      }

      lastError = error;
      console.error(`create-order insert error (attempt ${attempt})`, error);

      // Duplicate idempotency key: another concurrent request already created it.
      if ((error as { code?: string } | null)?.code === "23505") {
        const { data: existing } = await supabase
          .from("orders")
          .select("id, access_token")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();
        if (existing) {
          created = existing as { id: string; access_token: string };
          break;
        }
      }

      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, attempt * 350));
      }
    }

    if (!created) {
      await logServerError(supabase, {
        source: "create-order",
        scope: "order_insert_failed",
        message:
          (lastError as { message?: string } | null)?.message ??
          (typeof lastError === "string" ? lastError : JSON.stringify(lastError ?? {})),
        details: { offer_type: body.offer_type, amount_cents: body.amount_cents },
      });
      return jsonResponse({ error: "Falha ao criar pedido" }, 500);
    }
    order = created;
  }



  // Now call generate-pix internally
  const pixUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/generate-pix`;
  try {
    const pixRes = await fetch(pixUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({ order_id: order.id }),
      signal: AbortSignal.timeout(45_000),
    });
    const pixData = await pixRes.json();
    if (!pixRes.ok) {
      console.error("generate-pix failed", pixData);
      await logServerError(supabase, {
        source: "create-order",
        scope: "pix_generate_failed",
        message: (pixData as { error?: string })?.error ?? "Falha ao gerar PIX",
        order_id: order.id,
        details: pixData,
      });
      return jsonResponse({ order_id: order.id, access_token: order.access_token,
        amount_cents: amountCents, pix_pending: true, message: "Pedido salvo. Vamos tentar gerar o PIX novamente." });
    }

    // Fire UTMify "waiting_payment" (pending sale) — dedup by utmify_waiting_sent_at.
    // Roda em background (waitUntil): o POST na UTMify não pode atrasar a entrega
    // do PIX ao cliente. Antes isto era aguardado e somava 1–3s no checkout.
    const sendUtmifyWaiting = async () => {
      try {
        if (skipUtmify({ is_test: isTestRequest, customer_email: body.customer_email })) return;
        const { data: cfg } = await supabase
          .from("configurations")
          .select("value")
          .eq("key", "UTMIFY_API_TOKEN")
          .maybeSingle();
        const UTMIFY_API_TOKEN = (cfg as { value?: string } | null)?.value || Deno.env.get("UTMIFY_API_TOKEN");
        if (!UTMIFY_API_TOKEN) return;
        const productName = utmifyProductName({
          offer_type: body.offer_type,
          quantity: body.quantity,
          colors,
          upsell_bottle: hasUpsell,
          upsell_clarinha: hasBanana,
          upsell_kit: hasKit,
          upsell_kit_flash: kitIsFlash,
          upsell_kit5: hasKit5,
          upsell_kit5_flash: kit5IsFlash,
          brush_units: brush.units,
        });
        const utmifyPayload = {
          orderId: order!.id,
          platform: "BeautyFlash",
          paymentMethod: "pix",
          status: "waiting_payment",
          createdAt: utmifyDate(),
          approvedDate: null,
          customer: {
            name: body.customer_name,
            email: body.customer_email,
            phone: body.customer_phone,
            document: body.customer_cpf.replace(/\D/g, ""),
          },
          products: [{
            id: productName, name: productName, planId: productName, planName: productName,
            quantity: body.quantity, priceInCents: body.amount_cents,
          }],
          trackingParameters: utmifyTracking(utm),

          commission: utmifyCommission(body.amount_cents),
        };
        const utmRes = await postUtmify(UTMIFY_API_TOKEN, utmifyPayload);
        if (utmRes.ok) {
          await supabase.from("orders").update({ utmify_waiting_sent_at: new Date().toISOString() }).eq("id", order!.id);
        } else {
          console.error("UTMify waiting_payment failed", utmRes.status, await utmRes.text());
        }
      } catch (e) {
        console.error("UTMify waiting_payment exception", e);
      }
    };

    const bg = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (bg?.waitUntil) bg.waitUntil(sendUtmifyWaiting());
    else void sendUtmifyWaiting();


    return jsonResponse({
      order_id: order.id,
      access_token: order.access_token,
      pix_code: pixData.pix_code,
      pix_qr_image: pixData.pix_qr_image,
      amount_cents: amountCents,
    });

  } catch (e) {
    console.error("generate-pix exception", e);
    return jsonResponse({
      order_id: order.id,
      access_token: order.access_token,
      amount_cents: amountCents,
      pix_pending: true,
      message: "Pedido salvo. Vamos tentar gerar o PIX novamente.",
    });
  }
});
