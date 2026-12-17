// Recebimento de pedidos dos vendedores (plataforma de rastreio).
// O vendedor envia POST com X-Api-Key (ou ?key=). A chave é emitida pelo
// administrador; validamos tudo e gravamos o pedido numa única operação no banco.
// Não há créditos: a cobrança é feita por split fora desta plataforma.
// O pedido entra no mesmo rastreio usado pelos transportadores.
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { parseSellerOrder, trackingCode } from "../_shared/seller-order.ts";
import { SITE_URL } from "../_shared/shipping-brand.ts";
import { sendSellerConfirmation } from "../_shared/seller-confirmation.ts";
import { emitTrackingCreated } from "../_shared/partner-events.ts";

const ingestCorsHeaders = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": `${corsHeaders["Access-Control-Allow-Headers"]}, x-api-key`,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...ingestCorsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: ingestCorsHeaders });
  if (req.method !== "POST") return json({ error: "Use o método POST." }, 405);

  const apiKey = (req.headers.get("x-api-key") ?? new URL(req.url).searchParams.get("key") ?? "").trim();
  if (!apiKey || apiKey.length > 200) return json({ error: "Chave ausente: use o header X-Api-Key ou ?key= na URL" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Serviço temporariamente indisponível." }, 503);
  const db = createClient(url, serviceKey);

  const raw = await req.text();
  if (raw.length > 20_000) return json({ error: "Payload muito grande (máx. 20 KB)" }, 413);

  const { data: store, error: storeError } = await db.from("stores").select("id, name").eq("api_key", apiKey).is("deleted_at", null).maybeSingle();
  if (storeError) return json({ error: "Serviço temporariamente indisponível." }, 503);
  if (!store) return json({ error: "Chave de API inválida" }, 401);

  const log = async (status: "success" | "error", payload: unknown, error?: string) => {
    const { error: e } = await db.from("webhook_logs").insert({ store_id: store.id, status, payload, error_message: error ?? null });
    if (e) console.error("track-ingest log failed", e.message);
  };

  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    await log("error", null, "JSON inválido");
    return json({ error: "JSON inválido" }, 400);
  }

  const parsed = parseSellerOrder(body);
  if (parsed.ok === false) {
    await log("error", body, parsed.message);
    return json({ error: parsed.message, invalid_fields: parsed.invalid_fields }, 400);
  }

  const { data: result, error } = await db.rpc("consume_credit_and_create_order", { p_store_id: store.id, p: parsed.order });
  if (error) {
    console.error("track-ingest rpc failed", error.message);
    await log("error", body, "falha ao criar o rastreio");
    return json({ error: "Falha ao criar o rastreio. Tente novamente." }, 500);
  }
  const r = result as { error?: string; id?: string; replayed?: boolean };
  if (r?.error === "reference_conflict") {
    await log("error", body, "Número do pedido já usado com dados diferentes");
    return json({ error: "Referência já utilizada com dados diferentes." }, 409);
  }
  // A conta foi desativada entre a leitura da chave e a gravação.
  if (r?.error === "store_inactive") return json({ error: "Chave de API inválida" }, 401);
  if (!r?.id) return json({ error: "Resposta indisponível. Consulte o painel antes de reenviar." }, 500);

  const code = trackingCode(r.id);
  if (!r.replayed) EdgeRuntime.waitUntil(sendSellerConfirmation(db, r.id).catch((e) => console.error("seller confirmation failed", e instanceof Error ? e.message : e)));
  // Split: avisa o sistema de vendas do sócio (R$ 1 por rastreio novo; reenvio não cobra de novo).
  if (!r.replayed) EdgeRuntime.waitUntil(emitTrackingCreated(db, r.id).catch((e) => console.error("partner event failed", e instanceof Error ? e.message : e)));

  await log("success", body);
  return json({
    ok: true,
    tracking_code: code,
    tracking_url: `${SITE_URL}/rastreio/${code}`,
    shipment_id: r.id,
    replayed: Boolean(r.replayed),
  }, r.replayed ? 200 : 201);
});
