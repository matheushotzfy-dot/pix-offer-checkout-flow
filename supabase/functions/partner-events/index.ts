// Reenvio dos eventos de split ao sistema do sócio. Chamado pelo agendador a
// cada 5 minutos (Bearer CRON_SECRET/service role). Também cria o evento de
// pedidos que ficaram sem ele (ex.: queda no meio do envio).
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { deliverPartnerEvent, emitTrackingCreated, TRACKING_CREATED } from "../_shared/partner-events.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const denied = authenticateCronRequest(req);
  if (denied) return denied;
  if (!(Deno.env.get("PARTNER_WEBHOOK_URL") ?? "").trim()) return json({ ok: true, skipped: "PARTNER_WEBHOOK_URL não configurada" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Pedidos de seller das últimas 2h sem evento (só repara falhas recentes; nunca cobra histórico antigo).
  const since = new Date(Date.now() - 2 * 3600_000).toISOString();
  const { data: recent } = await db.from("orders").select("id").not("store_id", "is", null).eq("is_test", false).gte("created_at", since).limit(500);
  let created = 0;
  if (recent?.length) {
    const ids = recent.map((o) => o.id);
    const { data: have } = await db.from("partner_events").select("order_id").eq("event", TRACKING_CREATED).in("order_id", ids);
    const known = new Set((have ?? []).map((e) => e.order_id));
    for (const id of ids) if (!known.has(id)) { await emitTrackingCreated(db, id); created++; }
  }

  const { data: due, error } = await db.from("partner_events").select("id, event, order_id, payload, attempts")
    .eq("status", "pending").lte("next_attempt_at", new Date().toISOString()).order("next_attempt_at").limit(100);
  if (error) return json({ ok: false, error: error.message }, 500);
  const result: Record<string, number> = {};
  for (const row of due ?? []) { const s = await deliverPartnerEvent(db, row); result[s] = (result[s] ?? 0) + 1; }
  return json({ ok: true, created, delivered: result });
});
