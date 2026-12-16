// Envia um pedido de teste pelo webhook real da loja do usuário logado,
// confere o resultado e depois remove o rastreio devolvendo o crédito.
// O e-mail .invalid garante que nenhum e-mail real seja enviado.
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { SITE_URL } from "../_shared/shipping-brand.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  // Créditos e painel do seller saíram do ar em 16/12/2026: a cobrança é por split fora daqui.
  if (Deno.env.get("SELLER_PANEL_OPEN") !== "true") {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { "Content-Type": "application/json" } });
  }
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Serviço indisponível." }, 503);
    const db = createClient(url, serviceKey);
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Entre na sua conta." }, 401);
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u.user) return json({ error: "Sessão inválida." }, 401);

    const { data: store } = await db.from("stores").select("id, api_key").eq("user_id", u.user.id).maybeSingle();
    if (!store) return json({ error: "Loja não encontrada." }, 404);


    const ref = `teste-${crypto.randomUUID()}`;
    const payload = {
      client_reference_id: ref,
      product_name: "Pedido de teste",
      product_description: "Teste automático do webhook — será removido",
      product_image_url: `${SITE_URL}/email/kit-1.jpg`,
      quantity: 1, amount_cents: 100,
      customer_name: "Cliente Teste", customer_cpf: "52998224725",
      customer_email: "teste@rastreio.invalid", customer_phone: "11999998888",
      cep: "01310100", address_street: "Av. Paulista", address_number: "1000",
      address_neighborhood: "Bela Vista", address_city: "São Paulo", address_state: "SP",
    };
    const endpoint = `${url}/functions/v1/track-ingest?key=${encodeURIComponent(store.api_key)}`;
    let reply: Record<string, unknown> = { ok: false, error: "Não foi possível confirmar o teste." };
    let shipmentId: string | null = null;
    try {
      const res = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        reply = { ok: false, status: res.status, error: out.error ?? "Falha no webhook" };
      } else {
        shipmentId = typeof out.shipment_id === "string" ? out.shipment_id : null;
        const again = await fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000),
        }).then(async (r) => ({ status: r.status, body: await r.json() })).catch(() => null);
        const duplicateBlocked = again?.status === 200 && again.body?.tracking_code === out.tracking_code && again.body?.replayed === true;
        reply = {
          ok: Boolean(shipmentId && duplicateBlocked),
          tracking_code: out.tracking_code, tracking_url: out.tracking_url,
          duplicate_blocked: duplicateBlocked,
          ...(!duplicateBlocked ? { error: "Pedido recebido, mas o reenvio não pôde ser confirmado." } : {}),
        };
      }
    } catch {
      reply = { ok: false, error: "A resposta do webhook não chegou. Verificamos a remoção do pedido de teste." };
    } finally {
      // Recover by the per-store unique reference even when the response was lost.
      if (!shipmentId) {
        const { data: persisted, error: lookupError } = await db.from("orders").select("id")
          .eq("store_id", store.id).eq("external_reference", ref).maybeSingle();
        shipmentId = persisted?.id ?? null;
        if (lookupError) reply = { ok: false, error: "Não foi possível confirmar a limpeza do teste. Confira seu histórico antes de repetir." };
      }
      if (shipmentId) {
        const { data: bal, error: re } = await db.rpc("remove_test_order", { p_store_id: store.id, p_order_id: shipmentId });
        if (re) {
          console.error("remove_test_order", re.message);
          reply = { ...reply, ok: false, refunded: false, error: "Pedido recebido, mas o estorno do teste falhou. Confira seu histórico antes de repetir." };
        } else reply = { ...reply, refunded: true, credits_remaining: bal };
      }
    }
    return json(reply);
  } catch (e) {
    console.error("test-webhook", e);
    return json({ error: "Erro inesperado no teste." }, 500);
  }
});
