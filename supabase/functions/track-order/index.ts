import { hasFiveBump, fiveOrderLabel, umbrella5PriceCents, hasUmbrellaBump, hasPrintedBump, orderBaseUnits, baseOrderColors, kitOrderLabel, umbrellaBumpPriceCents } from "../_shared/umbrella-bump.ts";
// Public tracking lookup: by CPF or by short order code (first 8 chars of order id)
// Returns minimal order info (no PII like email/phone) only for paid orders.
import { colorsSummary } from "../_shared/product-colors.ts";
import { sellerItems } from "../_shared/shipping-brand.ts";
import { refundPublicReceipt, REFUND_RECEIPT_COLUMNS } from "../_shared/refund-stage.ts";
import { makeRefundProof } from "../_shared/refund-proof.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let body: { query?: string };
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }

  const raw = (body.query ?? "").trim();
  if (!raw) return json({ error: "informe CPF ou código do pedido" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const digits = raw.replace(/\D/g, "");
  const SELECT_COLS =
    "id, store_id, items, customer_name, customer_cpf, address_street, address_number, address_neighborhood, address_city, address_state, cep, status, delivered_at, created_at, purchase_event_sent_at, offer_type, quantity, amount_cents, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, upsell_spray, brush_units, brush_cents, brush_mode, colors, postsell_kit, postsell_spray, parent_order_id";

  /** CPF com máscara, para casar com registros salvos formatados. */
  const maskCpf = (d: string) =>
    d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");

  /** Filtro OR que cobre CPF salvo com ou sem pontuação. */
  const cpfOrFilter = (d: string) => `customer_cpf.eq.${d},customer_cpf.eq.${maskCpf(d)}`;

  /**
   * Converte um prefixo hexadecimal do id em um intervalo de UUID válido,
   * permitindo busca indexada por código curto — sem varrer tabela alguma.
   */
  function uuidRangeFromPrefix(prefix: string): { lo: string; hi: string } | null {
    const hex = prefix.replace(/-/g, "");
    if (!/^[0-9a-f]+$/.test(hex) || hex.length > 32) return null;
    const fmt = (s: string) =>
      `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
    return { lo: fmt(hex.padEnd(32, "0")), hi: fmt(hex.padEnd(32, "f")) };
  }

  let order: any = null;

  // Cancelled purchases retain a visible, factual refund status; no delivery simulation.
  let refundLookup = supabase.from("orders")
    .select(`id,created_at,refund_requests!inner(${REFUND_RECEIPT_COLUMNS})`)
    .order("created_at", { ascending: false }).limit(20);
  if (digits.length === 11 && /^[\d.\-]+$/.test(raw)) {
    refundLookup = refundLookup.or(cpfOrFilter(digits));
  } else if (/^[a-f\d]{8}$/i.test(raw) || /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(raw)) {
    const range = uuidRangeFromPrefix(raw.toLowerCase());
    if (range) refundLookup = refundLookup.gte("id", range.lo).lte("id", range.hi);
    else return json({ error: "código inválido" }, 400);
  } else {
    // The legacy tracking lookup below still supports its historical code shapes.
    refundLookup = refundLookup.eq("id", "00000000-0000-0000-0000-000000000000");
  }
  const { data: refundOrders, error: refundError } = await refundLookup;
  if (refundError) return json({ error: "Não foi possível consultar o pedido" }, 500);
  const requestOf = (o: any) => Array.isArray(o?.refund_requests) ? o.refund_requests[0] : o?.refund_requests;
  // Um CPF com vários reembolsos vê primeiro o que espera uma ação dele (nova chave PIX); senão, o mais recente.
  const refundOrder = refundOrders?.find((o: any) => requestOf(o) && refundPublicReceipt(requestOf(o)).stage === "attempt_failed") ?? refundOrders?.[0];
  const refundRequest = requestOf(refundOrder);
  // A prova assinada prende o cadastro da chave PIX a este pedido exato, por 30 minutos.
  if (refundOrder && refundRequest) return json({ id: refundOrder.id, code: refundOrder.id.slice(0, 8).toUpperCase(), refund_request: refundPublicReceipt(refundRequest), refund_proof: await makeRefundProof(refundOrder.id, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!) });

  if (digits.length === 11) {
    // Busca por CPF — consulta direta e indexada, sem limite de linhas nem
    // recorte por data: qualquer pedido pago, de qualquer época, é encontrado.
    // Ignora os pedidos do Kit Casa Seca (viajam na MESMA remessa).
    const { data, error } = await supabase
      .from("orders")
      .select(SELECT_COLS)
      .eq("status", "paid")
      .or(cpfOrFilter(digits))
      .neq("postsell_kit", true)
      .neq("postsell_spray", true)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) console.error("track-order cpf query failed", error.message);
    order = data?.[0] ?? null;
  } else {
    // Busca pelo código curto (primeiros caracteres do id), sem diferenciar caixa.
    const code = raw.toLowerCase().replace(/[^a-f0-9-]/g, "");
    if (code.length < 6) return json({ error: "código inválido" }, 400);
    const range = uuidRangeFromPrefix(code);
    if (!range) return json({ error: "código inválido" }, 400);
    const { data, error } = await supabase
      .from("orders")
      .select(SELECT_COLS)
      .eq("status", "paid")
      .gte("id", range.lo)
      .lte("id", range.hi)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) console.error("track-order code query failed", error.message);
    order = data?.[0] ?? null;
  }


  if (!order) return json({ error: "Pedido não encontrado ou ainda não foi pago" }, 404);

  // Se o cliente digitou o código do pedido do kit, mostramos o pedido pai
  // (é ele que carrega o trajeto e a remessa completa).
  if ((order.postsell_kit === true || order.postsell_spray === true) && order.parent_order_id) {
    const { data: parent } = await supabase
      .from("orders")
      .select(SELECT_COLS)
      .eq("id", order.parent_order_id)
      .maybeSingle();
    if (parent) order = parent;
  }

  /**
   * Consolidação da REMESSA. O cliente pode ter:
   *  - o combo escolhido no checkout e o frasco extra
   *  - itens históricos vinculados a pedidos anteriores
   *  - outra compra avulsa feita no mesmo dia com o mesmo CPF
   * Tudo isso viaja na MESMA caixa, então precisa aparecer junto no rastreio.
   */
  const cpfDigits = (order.customer_cpf ?? "").replace(/\D/g, "");
  const { data: children } = await supabase
    .from("orders")
    .select("id, offer_type, quantity, amount_cents, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, upsell_spray, brush_units, brush_cents, brush_mode, colors, postsell_kit, postsell_spray, status, created_at, purchase_event_sent_at")
    .eq("parent_order_id", order.id)
    .eq("status", "paid");

  // Pedidos avulsos do mesmo CPF pagos em até 24h do pedido principal.
  // Consulta filtrada pelo próprio CPF: sem limite de linhas e sem depender
  // de o pedido ser recente.
  const paidRefIso = order.purchase_event_sent_at ?? order.created_at;
  const paidRef = new Date(paidRefIso).getTime();
  const WINDOW_MS = 24 * 3600 * 1000;
  const { data: sameCpf } = cpfDigits
    ? await supabase
        .from("orders")
        .select("id, store_id, customer_cpf, offer_type, quantity, amount_cents, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, upsell_spray, brush_units, brush_cents, brush_mode, colors, postsell_kit, postsell_spray, status, created_at, purchase_event_sent_at")
        .eq("status", "paid")
        .or(cpfOrFilter(cpfDigits))
        .gte("created_at", new Date(paidRef - 2 * WINDOW_MS).toISOString())
        .lte("created_at", new Date(paidRef + 2 * WINDOW_MS).toISOString())
    : { data: [] as any[] };

  const siblings = (sameCpf ?? []).filter((o: any) => {
    if (o.id === order.id) return false;
    // Pedidos de vendedores nunca se juntam: cada rastreio mostra só a própria compra.
    if (order.store_id || o.store_id) return false;
    if (o.postsell_kit === true || o.postsell_spray === true) return false; // já entram como filhos
    const t = new Date(o.purchase_event_sent_at ?? o.created_at).getTime();
    return Math.abs(t - paidRef) <= WINDOW_MS;
  });


  const OFFER_TITLE: Record<string, string> = {
    single: "Vivenpro · 1 guarda-chuva dobrável",
    duo: "Vivenpro · 2 guarda-chuvas dobráveis",
    trio: "Vivenpro · 3 guarda-chuvas dobráveis",
    mega: "Vivenpro · 5 guarda-chuvas dobráveis",
  };
  const BY_QTY: Record<number, string> = { 1: "single", 2: "duo", 3: "trio", 4: "mega", 5: "mega" };

  interface Item { kind: string; offer_id: string | null; title: string; quantity: number; amount_cents: number | null; image_url?: string; unit_amount_cents?: number | null; description?: string | null }
  const items: Item[] = [];

  const pushOrderItems = (o: any) => {
    const baseQty = orderBaseUnits(o);
    const offerId = OFFER_TITLE[String(o.offer_type || "")] ? String(o.offer_type) : (BY_QTY[baseQty] ?? "single");
    items.push({
      kind: "kit",
      offer_id: offerId,
      title: colorsSummary(baseOrderColors(o)) ? `${OFFER_TITLE[offerId]} (${colorsSummary(baseOrderColors(o))})` : OFFER_TITLE[offerId],
      quantity: baseQty,
      // O valor do pedido já inclui extras e frete — não exibimos por item
      // para não dar a impressão de cobrança dupla.
      amount_cents: null,
    });
    if (o.upsell_bottle) {
      items.push({ kind: "bump", offer_id: null, title: "Item extra", quantity: 1, amount_cents: 1499 });
    }
    if (o.upsell_clarinha) items.push({ kind: "legacy", offer_id: null, title: "Item adicional de compra anterior", quantity: 1, amount_cents: 1999 });
    if (o.upsell_kit) {
      items.push({
        kind: hasPrintedBump(o) ? "umbrella_printed" : hasUmbrellaBump(o) ? "umbrella_extra" : "kit_ritual",
        offer_id: hasUmbrellaBump(o) ? "trio" : "kit",
        title: kitOrderLabel(o),
        quantity: hasUmbrellaBump(o) ? 3 : 1,
        amount_cents: umbrellaBumpPriceCents(o),
      });
    }
    if (hasFiveBump(o)) {
      items.push({ kind: "umbrella_printed", offer_id: "five", title: fiveOrderLabel(o), quantity: 5, amount_cents: umbrella5PriceCents(o) });
    }
    if (Number(o.brush_units) > 0) {
      const n = Number(o.brush_units);
      items.push({
        kind: "brush",
        offer_id: "brush",
        title: n === 1 ? "Escova lingual dupla face" : `${n} escovas linguais dupla face`,
        quantity: n,
        amount_cents: Number(o.brush_cents) || null,
      });
    }
    if (o.upsell_spray) {
      items.push({
        kind: "spray_firminha",
        offer_id: "spray",
        title: "Oferta complementar",
        quantity: 1,
        amount_cents: 1999,
      });
    }
  };

  // Pedido de vendedor: nome, foto e quantidade exatamente como a loja enviou.
  const sellerList = order.store_id ? sellerItems(order) : [];
  if (sellerList.length) {
    sellerList.forEach((i) => items.push({ kind: "seller", offer_id: null, title: i.name, quantity: i.quantity, amount_cents: null, image_url: i.image_url || undefined, unit_amount_cents: i.amount_cents, description: i.description }));
  } else {
    pushOrderItems(order);
    siblings.forEach(pushOrderItems);
  }

  const kitChildren = (children ?? []).filter(
    (c: any) => c.postsell_kit === true || c.postsell_spray === true,
  );
  kitChildren.forEach((c: any) => {
    const isSpray = c.postsell_spray === true;
    items.push({
      kind: isSpray ? "postsell_spray" : "postsell_kit",
      offer_id: isSpray ? "spray" : "kit",
      title: isSpray
        ? "Oferta complementar"
        : "Kit Casa Seca",
      quantity: 1,
      amount_cents: c.amount_cents ?? null,
    });
  });

  // Total real da remessa = soma dos pedidos pagos (cada um já inclui extras e frete).
  const shipmentTotal = [order, ...siblings, ...kitChildren]
    .reduce((sum, o: any) => sum + Number(o.amount_cents ?? 0), 0);
  const potsTotal = items.reduce(
    (sum, i) => sum + (i.kind === "kit" || i.kind === "umbrella_extra" || i.kind === "seller" ? i.quantity : 1),
    0,
  );

  // Mask CPF before returning
  const maskedCpf = cpfDigits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.***.***-$4");
  const firstName = (order.customer_name ?? "").split(" ")[0] ?? "";

  return json({
    id: order.id,
    code: order.id.slice(0, 8).toUpperCase(),
    customer_first_name: firstName,
    customer_cpf_masked: maskedCpf,
    address_street: order.address_street,
    address_number: order.address_number,
    address_neighborhood: order.address_neighborhood,
    address_city: order.address_city,
    address_state: order.address_state,
    cep: order.cep,
    status: order.status,
    delivered_at: order.delivered_at,
    paid_at: paidRefIso,
    created_at: order.created_at,
    offer_type: order.offer_type,
    quantity: order.quantity,
    amount_cents: order.amount_cents,
    upsell_bottle: order.upsell_bottle === true,
    upsell_clarinha: order.upsell_clarinha === true,
    postsell_kit: kitChildren.length > 0,
    kit_amount_cents: kitChildren[0]?.amount_cents ?? null,
    /** Remessa consolidada: tudo o que vai na mesma caixa. */
    items,
    shipment_total_cents: shipmentTotal,
    shipment_pots: potsTotal,
    extra_orders: siblings.length,
  });
});
