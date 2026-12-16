import { authorizeEmailRequest } from "../_shared/email-auth.ts";
// Edge function: resend-recent-paid
// Envia o email de confirmação (via send-order-email / Twilio) para pedidos pagos
// nos últimos N dias (padrão 2 = ontem + hoje em America/Sao_Paulo).
// Idempotente: send-order-email respeita orders.confirmation_email_sent_at.
// Use ?force=1 para reenviar mesmo aos já enviados.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { TWILIO_ENABLED } from "../_shared/email-sender.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!await authorizeEmailRequest(req)) return json({ error: "Unauthorized" }, 401);

  // Envio desligado: nada é chamado e nada é marcado como enviado, então os
  // pedidos continuam pendentes para quando o envio for reativado.
  if (!TWILIO_ENABLED) return json({ ok: true, skipped: "email_disabled", total: 0, sent: 0, failed: 0, errors: [] });

  const url = new URL(req.url);
  const days = Math.min(Number(url.searchParams.get("days") ?? 2), 30);
  const force = url.searchParams.get("force") === "1";
  const dry = url.searchParams.get("dry_run") === "1";

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Janela: início do dia (BRT) de N-1 dias atrás até agora.
  // days=2 → cobre ontem + hoje.
  const now = new Date();
  const brtNow = new Date(now.getTime() - 3 * 3600 * 1000); // UTC-3
  const startBrt = new Date(brtNow);
  startBrt.setUTCHours(0, 0, 0, 0);
  startBrt.setUTCDate(startBrt.getUTCDate() - (days - 1));
  const startUtc = new Date(startBrt.getTime() + 3 * 3600 * 1000).toISOString();

  const limit = Math.min(Number(url.searchParams.get("limit") ?? 60), 500);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);

  let q = supabase
    .from("orders")
    .select("id, customer_email, confirmation_email_sent_at")
    .eq("status", "paid")
    .eq("is_test", false)
    .gte("created_at", startUtc)
    .not("customer_email", "is", null)
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);

  if (!force) q = q.is("confirmation_email_sent_at", null);

  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);

  const orders = data ?? [];
  if (dry) {
    return json({ ok: true, dry_run: true, window_start_utc: startUtc, days, force, count: orders.length });
  }

  const stats = { sent: 0, skipped: 0, failed: 0, errors: [] as string[] };

  async function sendOne(orderId: string, attempt = 0): Promise<void> {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/send-order-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({ order_id: orderId, force }),
    });
    const body = await res.json().catch(() => ({} as any));
    const detail = JSON.stringify(body);
    const isRate = res.status === 502 && /Rate limit/i.test(detail);
    if (isRate && attempt < 3) {
      const m = detail.match(/Retry after (\d+)ms/i);
      const wait = m ? Math.min(Number(m[1]) + 500, 30000) : 5000;
      await new Promise((r) => setTimeout(r, wait));
      return sendOne(orderId, attempt + 1);
    }
    if (!res.ok) {
      stats.failed++;
      stats.errors.push(`${orderId}: ${res.status} ${detail.slice(0, 140)}`);
    } else if (body?.skipped) {
      stats.skipped++;
    } else {
      stats.sent++;
    }
  }

  for (const o of orders) {
    try {
      await sendOne(o.id);
    } catch (e) {
      stats.failed++;
      stats.errors.push(`${o.id}: ${(e as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  return json({ ok: true, window_start_utc: startUtc, days, force, total: orders.length, ...stats });
});
