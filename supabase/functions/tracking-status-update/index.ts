import { emailLayout, emailOrderLinks, emailProduct, emailTheme } from "../_shared/email-layout.ts";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { emailHeaders } from "../_shared/email-headers.ts";
import { shouldNotifyTrackingStep, trackingNotificationKey } from "../_shared/tracking-email-rules.ts";
// Edge function: tracking-status-update
// Envia somente a entrada em trânsito; as demais movimentações ficam no rastreio.
// O marcador transit deduplica coleta e paradas regionais como um único aviso.
//
// Uso:
//   POST { since?: "2026-08-15", limit?: 200, dry_run?: true, order_id? }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "../_shared/email-sender.ts";
import { SITE_URL } from "../_shared/shipping-brand.ts";

import { getHubsForState as getHubs } from "../_shared/logistics-hubs.ts";
import { deliveryTimeline, deliveryDateLabel } from "../_shared/delivery-state.ts";

/**
 * Linha do tempo única (site, e-mails e crons usam EXATAMENTE a mesma fonte).
 * Regras reais: coleta só em dia útil até as 17h e trânsito por UF.
 */
import {
  buildTimeline as buildSharedTimeline,
  computeMilestones,
  toBrasilia,
  fmtBR as fmt,
  type TimelineStep,
} from "../_shared/tracking-timeline.ts";

interface Step { key: string; kind: "ok" | "alert" | "fail"; title: string; detail: string; date: Date }

function buildTimeline(paidAtIso: string, city: string, state: string): Step[] {
  return buildSharedTimeline(paidAtIso, city, state, getHubs(state)) as TimelineStep[];
}

function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Monta assunto + HTML com o status REAL do pedido neste instante. */
function buildEmail(order: any, trackingCode: string) {
  const first = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const paidAtIso = order.purchase_event_sent_at ?? order.created_at;
  const steps = buildTimeline(paidAtIso, order.address_city, order.address_state);
  const now = toBrasilia(new Date());

  const done = deliveryTimeline(paidAtIso, order.address_city, order.address_state, order.delivered_at);
  const current = done[done.length - 1] ?? steps[0];
  const next = order.delivered_at ? null : steps.find((s) => s.date > now && s.key !== "refund") ?? null;
  const arrival = steps.find((s) => s.key === "arrival");

  const trackingUrl = `${SITE_URL}/rastreio/${trackingCode}`;
  const history = done.slice(-3).reverse().map((s, i) => `
    <tr>
      <td style="padding:10px 0;border-bottom:${i === 2 ? "none" : `1px solid ${emailTheme.border}`};">
        <div style="font-size:14px;font-weight:700;color:${i === 0 ? emailTheme.primary : emailTheme.foreground};">${esc(s.title)}</div>
        <div style="font-size:13px;color:${emailTheme.muted};margin-top:3px;line-height:1.5;">${esc(s.detail)}</div>
        <div style="font-size:12px;color:${emailTheme.muted};margin-top:3px;">${deliveryDateLabel(s)}</div>
      </td>
    </tr>`).join("");

  // ANTI-SPOILER: só antecipamos etapas POSITIVAS (kind "ok"). Eventos de
  // alerta/falha nunca são anunciados antes de acontecerem.
  const nextBlock = next
    ? next.kind === "ok"
      ? `<div style="background:${emailTheme.accentSoft};border-radius:10px;padding:14px;margin-top:16px;font-size:13px;color:${emailTheme.muted};line-height:1.6;">
          <strong>Próxima atualização prevista:</strong> ${esc(next.title)}<br>
          ${esc(next.detail)}<br>
          <span style="color:${emailTheme.muted};">Previsão: ${deliveryDateLabel(next)}</span>
         </div>`
      : `<div style="background:${emailTheme.accentSoft};border-radius:10px;padding:14px;margin-top:16px;font-size:13px;color:${emailTheme.muted};line-height:1.6;">
          <strong>Próxima atualização:</strong> assim que a transportadora registrar uma nova movimentação, você recebe o aviso e ela aparece no rastreio.
         </div>`
    : "";

  const arrivalBlock = !order.delivered_at && arrival && arrival.date > now
    ? `<div style="background:${emailTheme.surface};border:1px solid ${emailTheme.border};border-radius:10px;padding:14px;margin-top:14px;font-size:13px;color:${emailTheme.muted};line-height:1.6;">
        <strong>Previsão de chegada em ${esc(order.address_city)}/${esc(order.address_state)}:</strong> ${fmt(arrival.date)}.<br>
        A entrega é feita no endereço cadastrado: ${esc(order.address_street)}, ${esc(order.address_number)} — ${esc(order.address_neighborhood)}.
        Garanta que alguém possa receber o pedido no período comercial.
       </div>`
    : "";

  const notificationKey = trackingNotificationKey(current.key);
  const title = notificationKey ? "Pedido em trânsito" : current.title;
  const subject = `Pedido ${trackingCode}: ${title} — acompanhe o rastreio`;

  const links = emailOrderLinks(String(order.id), String(order.access_token ?? ""), trackingCode);
  const html = emailLayout({
    title, eyebrow: "Atualização do seu pedido", tone: order.delivered_at ? "success" : "info",
    preview: `${current.title} · ${current.detail}`, code: trackingCode,
    trackingUrl: trackingUrl, refundUrl: links.refund,
    body: `<p style="margin:0 0 14px;font-size:15px;line-height:1.8;"><strong>${esc(first)}</strong>, este é o status atual do seu pedido.</p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.8;color:${emailTheme.muted};">${esc(current.detail)}<br>Acompanhe o trajeto planejado e as datas previstas. A entrega é confirmada pela nossa equipe.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:8px 0;font-size:12px;font-weight:700;color:${emailTheme.foreground};">ÚLTIMAS ATUALIZAÇÕES</td></tr>${history}</table>
      ${nextBlock}${arrivalBlock}${emailProduct(order)}`,
  });

  return { subject, html, currentTitle: title, currentKey: notificationKey ?? current.key };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function sendEmail(order: any, subject: string, html: string) {
  const res = await sendSiteEmail({
      from: FROM_EMAIL,
      to: [order.customer_email],
      reply_to: REPLY_TO,
      subject,
      html,
      headers: emailHeaders(`status-${order.id}`),
      tags: [{ name: "type", value: "tracking_status_update" }],
    });
  if (!res.ok) {
    console.error("Twilio failed", res.status, await res.text(), "order", order.id);
    return false;
  }
  return true;
}

const SELECT_COLS =
  "id, status, is_test, colors, items, store_id, access_token, delivered_at, offer_type, quantity, upsell_bottle, upsell_kit, upsell_spray, brush_units, brush_cents, brush_mode, postsell_kit, postsell_spray, parent_order_id, amount_cents, customer_name, customer_email, address_street, address_number, address_neighborhood, address_city, address_state, created_at, purchase_event_sent_at, tracking_status_email_sent_at, tracking_status_email_key";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!await authorizeEmailRequest(req)) return jsonResponse({ error: "Unauthorized" }, 401);

  if (!TWILIO_ENABLED) return jsonResponse({ ok: true, skipped: "email_disabled" });


  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let body: { since?: string; limit?: number; dry_run?: boolean; order_id?: string } = {};
  if (req.method === "POST") { try { body = await req.json(); } catch { /* vazio */ } }

  // Preview never sends. Real manual calls use the same rules and claims as scheduled calls.
  if (body.order_id) {
    const { data: one } = await supabase.from("orders").select(SELECT_COLS).eq("id", body.order_id).maybeSingle();
    if (!one) return jsonResponse({ error: "order not found" }, 404);
    const code = String(one.id).slice(0, 8).toUpperCase();
    const mail = buildEmail(one, code);
    if (body.dry_run) return jsonResponse({ ok: true, dry_run: true, code, subject: mail.subject, status: mail.currentTitle, html: mail.html });
    if (one.is_test) return jsonResponse({ ok: true, skipped: "test_order" });
    if (one.status !== "paid") return jsonResponse({ ok: true, skipped: "not_paid" });
    if (!shouldNotifyTrackingStep(mail.currentKey, one.tracking_status_email_key)) return jsonResponse({ ok: true, skipped: "event_disabled_or_already_sent" });
  }

  const limit = Math.min(Number(body.limit ?? 100), 300);

  const candidates = (offset: number) => {
    let query = supabase
    .from("orders")
    .select(SELECT_COLS)
    .eq("status", "paid")
    .eq("is_test", false)
    .not("customer_email", "is", null)
    .is("parent_order_id", null) // pedidos-filho (Kit/Spray pós-pago) viajam na mesma remessa
    .neq("postsell_kit", true)
    .neq("postsell_spray", true)
    .order("created_at", { ascending: true });
    if (body.since) query = query.gte("created_at", `${body.since}T00:00:00Z`);
    if (body.order_id) query = query.eq("id", body.order_id);
    return query.range(offset, offset + 999);
  };
  const first = await candidates(0);
  if (first.error) return jsonResponse({ error: first.error.message }, 500);
  const orders = [...(first.data ?? [])];
  for (let offset = 1000; orders.length === offset; offset += 1000) {
    const page = await candidates(offset);
    if (page.error) return jsonResponse({ error: page.error.message }, 500);
    orders.push(...(page.data ?? []));
    if ((page.data?.length ?? 0) < 1000) break;
  }

  let sent = 0, errors = 0;
  const byStatus: Record<string, number> = {};

  for (const o of orders ?? []) {
    if (!o.customer_email) continue;
    const code = String(o.id).slice(0, 8).toUpperCase();
    const mail = buildEmail(o, code);
    // Establish a baseline for old one-shot notices without a historical email blast.
    if (o.tracking_status_email_sent_at && !o.tracking_status_email_key && !o.delivered_at) {
      if (!body.dry_run) await supabase.from("orders").update({ tracking_status_email_key: mail.currentKey }).eq("id", o.id).is("tracking_status_email_key", null);
      continue;
    }
    if (!shouldNotifyTrackingStep(mail.currentKey, o.tracking_status_email_key)) continue;
    byStatus[mail.currentTitle] = (byStatus[mail.currentTitle] ?? 0) + 1;

    if (body.dry_run) continue;
    if (sent >= limit) break;
    const claim = new Date().toISOString();
    const expired = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const claimed = await supabase.from("orders").update({ tracking_email_claim_at: claim }).eq("id", o.id).eq("status", "paid")
      .or(`tracking_status_email_key.is.null,tracking_status_email_key.neq.${mail.currentKey}`)
      .or(`tracking_email_claim_at.is.null,tracking_email_claim_at.lt.${expired}`).select(SELECT_COLS).maybeSingle();
    if (claimed.error) { errors++; continue; }
    if (!claimed.data) continue;
    try {
      const fresh = buildEmail(claimed.data, code);
      if (!shouldNotifyTrackingStep(fresh.currentKey, claimed.data.tracking_status_email_key)) continue;
      const ok = await sendEmail(claimed.data, fresh.subject, fresh.html);
      if (ok) {
        const saved = await supabase.from("orders").update({ tracking_status_email_sent_at: new Date().toISOString(), tracking_status_email_key: fresh.currentKey }).eq("id", o.id).eq("tracking_email_claim_at", claim);
        if (saved.error) errors++; else sent++;
      } else errors++;
    } finally {
      await supabase.from("orders").update({ tracking_email_claim_at: null }).eq("id", o.id).eq("tracking_email_claim_at", claim);
    }
  }

  const remaining = (orders?.length ?? 0) === limit;
  console.log("tracking-status-update", { candidates: orders?.length ?? 0, sent, errors, byStatus });
  return jsonResponse({ ok: true, dry_run: !!body.dry_run, candidates: orders?.length ?? 0, sent, errors, byStatus, maybe_more: remaining });
});
