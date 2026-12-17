// Vigia operacional do checkout, executado por cron a cada 5 minutos.
//
// Dispara aviso no WhatsApp quando:
//   1) o PIX falhou repetidamente nos últimos 10 min (provedor fora do ar);
//   2) existem 15+ pedidos criados sem PIX na última hora (checkout travado);
//   3) existem 15+ pedidos com PIX gerado e nenhum pago na última hora
//      (sinal de que o pagamento não está sendo confirmado).
//
// Aceita chamada de cron (Bearer CRON_SECRET ou service_role) ou execução manual do
// painel (Bearer JWT de admin), sempre respondendo JSON com o diagnóstico.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { sendWhatsAppAlert } from "../_shared/whatsapp-alert.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/** Limite de pedidos parados que caracteriza problema. */
const PENDING_THRESHOLD = 15;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Autorização: cron OU admin logado.
  const cronFail = authenticateCronRequest(req);
  if (cronFail) {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = auth.slice(7);
    // O agendador interno chama com a chave de serviço ou com o token do monitor.
    const isService = token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
      || token === Deno.env.get("ALERTS_CRON_TOKEN");
    const { data: u } = isService ? { data: null } : await admin.auth.getUser(token);
    if (!isService) {
      const uid = u?.user?.id;
      if (!uid) return json({ error: "Unauthorized" }, 401);
      const { data: role } = await admin
        .from("user_roles").select("role").eq("user_id", uid).eq("role", "admin").maybeSingle();
      if (!role) return json({ error: "Forbidden" }, 403);
    }
  }

  try {
    const now = Date.now();
    const since10 = new Date(now - 10 * 60_000).toISOString();
    const since60 = new Date(now - 60 * 60_000).toISOString();

    const [failsRes, recentRes] = await Promise.all([
      admin.from("error_logs")
        .select("id, gateway, message")
        .eq("source", "generate-pix")
        .gte("created_at", since10),
      admin.from("orders")
        .select("id, status, pix_code, created_at")
        .gte("created_at", since60)
        .neq("postsell_kit", true),
    ]);

    const fails = failsRes.data ?? [];
    const hardFails = fails.length;
    const orders = (recentRes.data ?? []) as Array<{ status: string; pix_code: string | null }>;

    const withoutPix = orders.filter((o) => !o.pix_code && o.status !== "paid").length;
    const waitingPayment = orders.filter((o) => !!o.pix_code && o.status !== "paid").length;
    const paid = orders.filter((o) => o.status === "paid").length;

    const alerts: string[] = [];

    if (hardFails >= 5) {
      const sent = await sendWhatsAppAlert(admin, {
        key: "pix_failures_burst",
        throttleMinutes: 15,
        text: `🚨 ERRO NO PIX\n${hardFails} falhas de geração nos últimos 10 min.\nOs provedores de pagamento podem estar fora do ar.\nPedidos sem PIX na última hora: ${withoutPix}`,
      });
      if (sent) alerts.push("pix_failures_burst");
    }

    if (withoutPix >= PENDING_THRESHOLD) {
      const sent = await sendWhatsAppAlert(admin, {
        key: "orders_without_pix",
        throttleMinutes: 30,
        text: `⚠️ CHECKOUT TRAVADO\n${withoutPix} pedidos criados na última hora ficaram SEM código PIX.\nProvavelmente o provedor não está gerando. Verifique o painel.`,
      });
      if (sent) alerts.push("orders_without_pix");
    }

    if (waitingPayment >= PENDING_THRESHOLD && paid === 0) {
      const sent = await sendWhatsAppAlert(admin, {
        key: "pending_no_payment",
        throttleMinutes: 30,
        text: `⚠️ NENHUM PAGAMENTO CONFIRMADO\n${waitingPayment} pedidos com PIX gerado na última hora e 0 pagos.\nPode ser falha na confirmação do pagamento.`,
      });
      if (sent) alerts.push("pending_no_payment");
    }

    return json({
      ok: true,
      checked_at: new Date(now).toISOString(),
      pix_failures_10min: hardFails,
      orders_last_hour: orders.length,
      without_pix: withoutPix,
      waiting_payment: waitingPayment,
      paid,
      alerts_sent: alerts,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro inesperado";
    console.error("alerts-monitor", message);
    return json({ error: message }, 500);
  }
});
