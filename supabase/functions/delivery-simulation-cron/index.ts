import { emailLayout, emailOrderLinks, emailProduct, emailTheme, escapeEmail } from "../_shared/email-layout.ts";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { canIssueAbsenceRefund, wallClockInstant } from "../_shared/delivery-state.ts";
import { refundDeadline } from "../_shared/refund-deadline.ts";
import { sendRefundEmail } from "../_shared/refund-email.ts";
import { emailHeaders } from "../_shared/email-headers.ts";
// Edge function: delivery-simulation-cron
// Sends 3 simulated delivery emails per paid order, matching the /rastreio timeline:
//   1) arrival in destination city
//   2) first delivery attempt failed
//   3) 3rd attempt failed -> refund in 10 business days
// Idempotent via orders.delivery_*_email_sent_at columns.
// Scheduled via pg_cron every 30 minutes.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "../_shared/email-sender.ts";
function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/**
 * Datas vêm do módulo compartilhado — mesma regra do site e dos e-mails
 * (coleta só em dia útil até as 17h, trânsito por UF).
 */
import {
  computeMilestones as sharedMilestones,
  toBrasilia,
} from "../_shared/tracking-timeline.ts";

function computeMilestones(paidAtIso: string, city: string, state: string) {
  const m = sharedMilestones(paidAtIso, state);
  return { ...m, city, state };
}

// ----- Email templates -----
const shell = (title: string, headline: string, tone: "info" | "warning" | "refund", bodyHtml: string, order: Record<string, unknown>, trackingCode: string) => {
  const links = emailOrderLinks(String(order.id), String(order.access_token ?? ""), trackingCode);
  return emailLayout({
    title: headline, eyebrow: title, tone, preview: `${headline} · pedido ${trackingCode}`,
    code: trackingCode, trackingUrl: links.tracking, refundUrl: links.refund,
    refundLabel: tone === "refund" ? "Acompanhar meu reembolso" : undefined,
    body: bodyHtml + emailProduct(order),
  });
};

function tplArrival(order: any, trackingCode: string) {
  const first = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const body = `
    <p style="margin:0;font-size:16px;line-height:1.5;"><strong>${escapeEmail(first)}</strong>, boas notícias!</p>
    <p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:${emailTheme.muted};">
      Seu pedido acabou de chegar na unidade de distribuição de <strong>${escapeEmail(order.address_city)}/${escapeEmail(order.address_state)}</strong>
      e sairá para entrega no próximo dia útil.
    </p>
    <div style="background:${emailTheme.accentSoft};border-radius:10px;padding:14px;margin-top:14px;font-size:13px;color:${emailTheme.muted};line-height:1.6;">
      <strong>⚠️ Importante:</strong> Garanta que alguém possa receber o pedido no endereço cadastrado,
      no período comercial. Assim a entrega acontece já na primeira visita do entregador.
    </div>`;
  return { subject: `Seu pedido chegou em ${escapeEmail(order.address_city)} — prepare-se para receber`, html: shell("Pedido na cidade destino", "Chegou na cidade de destino", "info", body, order, trackingCode) };
}

function tplFailed(order: any, trackingCode: string, attempt = 1) {
  const first = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const body = `
    <p style="margin:0;font-size:16px;line-height:1.5;"><strong>${escapeEmail(first)}</strong>, tentamos entregar hoje.</p>
    <p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:${emailTheme.muted};">
      Nosso entregador esteve em <strong>${escapeEmail(order.address_street)}, ${escapeEmail(order.address_number)} — ${escapeEmail(order.address_neighborhood)}, ${escapeEmail(order.address_city)}/${escapeEmail(order.address_state)}</strong>
      e não encontrou ninguém para receber.
    </p>
    <div style="background:${emailTheme.warningSoft};border:1px solid ${emailTheme.warning};border-radius:10px;padding:14px;margin-top:14px;font-size:14px;color:${emailTheme.warning};line-height:1.6;">
      <strong>${attempt === 1 ? "Faremos mais 2 tentativas nos próximos dias úteis." : "Faremos a última tentativa no próximo dia útil."}</strong><br>
      Por favor, garanta que alguém possa receber o pedido no endereço cadastrado.
      Após o terceiro dia sem entrega confirmada, a solicitação de reembolso será emitida automaticamente; a equipe devolverá o PIX em até 10 dias úteis.
    </div>`;
  return { subject: `Tentativa de entrega sem sucesso — nova tentativa no próximo dia útil`, html: shell("Tentativa de entrega falhou", `Destinatário ausente — ${attempt}ª tentativa`, "warning", body, order, trackingCode) };
}

function tplRefund(order: any, trackingCode: string) {
  const first = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const amount = (order.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const body = `
    <p style="margin:0;font-size:16px;line-height:1.5;"><strong>${escapeEmail(first)}</strong>, seu pedido teve três dias de tentativa sem recebimento confirmado.</p>
    <p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:${emailTheme.muted};">
      Após <strong>3 tentativas</strong> de entrega em ${escapeEmail(order.address_city)}/${escapeEmail(order.address_state)} sem localizar o destinatário,
      a solicitação de reembolso é emitida automaticamente.
    </p>
    <div style="background:${emailTheme.secondarySoft};border:1px solid ${emailTheme.secondary};border-radius:10px;padding:16px;margin-top:14px;font-size:14px;color:${emailTheme.foreground};line-height:1.6;">
      <strong>Solicitação de reembolso</strong><br>
      Nossa equipe devolverá <strong>${amount}</strong> em até 10 dias úteis para a mesma conta do pagamento (PIX). Este aviso não é comprovante de transferência.
    </div>
    <p style="margin:14px 0 0;font-size:13px;color:${emailTheme.muted};line-height:1.6;">
      Acompanhe a solicitação no site.
    </p>`;
  return { subject: `Solicitação de reembolso por ausência`, html: shell("Pedido devolvido", "Solicitação de reembolso", "refund", body, order, trackingCode) };
}

async function sendEmail(order: any, subject: string, html: string, tag: string) {
  const res = await sendSiteEmail({
      from: FROM_EMAIL, to: [order.customer_email], reply_to: REPLY_TO, subject, html,
      headers: emailHeaders(order.id),
      tags: [{ name: "type", value: tag }],
    });
  if (!res.ok) { console.error("Twilio failed", tag, res.status, await res.text(), "order", order.id); return false; }
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!await authorizeEmailRequest(req)) return jsonResponse({ error: "Unauthorized" }, 401);




  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 300);

  // Modo manual/teste: { order_id, stage: arrival|failed|refund, to_override }
  // envia um único e-mail sem marcar o pedido — usado para validar o layout.
  let manual: { order_id?: string; stage?: string; to_override?: string; dry_run?: boolean } = {};
  if (req.method === "POST") {
    try { manual = await req.json(); } catch { /* corpo vazio = execução do cron */ }
  }
  if (manual.order_id) {
    const { data: one } = await supabase.from("orders").select("*").eq("id", manual.order_id).maybeSingle();
    if (!one) return jsonResponse({ error: "order not found" }, 404);
    const code = String(one.id).slice(0, 8).toUpperCase();
    const stage = manual.stage ?? "arrival";
    const t = stage === "failed" || stage === "failed2" ? tplFailed(one, code, stage === "failed2" ? 2 : 1) : stage === "refund" ? tplRefund(one, code) : tplArrival(one, code);
    if (manual.dry_run) return jsonResponse({ ok: true, dry_run: true, subject: t.subject, html: t.html, delivered: Boolean(one.delivered_at) });
    if (one.delivered_at) return jsonResponse({ ok: true, skipped: "delivered" });
    if (one.is_test && !manual.to_override) return jsonResponse({ error: "Informe destinatário de teste" }, 400);
    if (!TWILIO_ENABLED) return jsonResponse({ ok: true, skipped: "email_disabled" });
    const target = { ...one, customer_email: manual.to_override || one.customer_email };
    const ok = await sendEmail(target, t.subject, t.html, `delivery_${stage}_manual`);
    return jsonResponse({ ok, manual: true, stage, sent_to: target.customer_email });
  }


  const candidateQuery = (offset: number) => supabase
    .from("orders")
    .select("id, access_token, delivered_at, is_test, colors, items, store_id, upsell_kit_flash, offer_type, quantity, upsell_bottle, upsell_kit, upsell_spray, brush_units, brush_cents, brush_mode, postsell_kit, postsell_spray, parent_order_id, amount_cents, customer_name, customer_email, address_street, address_number, address_neighborhood, address_city, address_state, cep, created_at, purchase_event_sent_at, delivery_arrival_email_sent_at, delivery_failed_email_sent_at, delivery_second_failed_email_sent_at, delivery_refund_email_sent_at")
    .eq("status", "paid")
    .is("delivered_at", null)
    .eq("is_test", false)
    .not("customer_email", "is", null)
    // Pedidos-filho (Kit/Spray pós-pagamento) viajam na MESMA remessa do pai:
    // enviar a jornada de entrega por eles duplicaria os e-mails do cliente.
    .is("parent_order_id", null)
    .neq("postsell_kit", true)
    .neq("postsell_spray", true)
    .order("created_at", { ascending: true })
    .range(offset, offset + 999);

  const first = await candidateQuery(0);
  if (first.error) return jsonResponse({ error: "query failed", details: first.error.message }, 500);
  const orders = [...(first.data ?? [])];
  // Scan all pages; old or not-yet-due rows must not starve later due orders.
  for (let offset = 1000; orders.length === offset; offset += 1000) {
    const chunk = await candidateQuery(offset);
    if (chunk.error) return jsonResponse({ error: "query failed", details: chunk.error.message }, 500);
    orders.push(...(chunk.data ?? []));
    if ((chunk.data?.length ?? 0) < 1000) break;
  }

  const now = new Date();
  const nowBH = toBrasilia(now);
  let arrivalSent = 0, failedSent = 0, secondFailedSent = 0, refundIssued = 0, refundSent = 0, errors = 0, historicalReview = 0;

  for (const o of orders ?? []) {
    const reference = o.purchase_event_sent_at ?? o.created_at;
    const m = computeMilestones(reference, o.address_city, o.address_state);
    const dueAt = wallClockInstant(m.refundScheduled);
    const code = String(o.id).slice(0, 8).toUpperCase();
    if (nowBH >= m.attempt3Fail) {
      if (!canIssueAbsenceRefund("paid", o.delivered_at, dueAt, now)) { historicalReview++; continue; }
      if (manual.dry_run) { refundIssued++; continue; }
      const { data: request, error: issueError } = await supabase.rpc("issue_absence_refund", {
        p_order_id: o.id, p_due_at: dueAt, p_payment_reference: reference, p_deadline: refundDeadline(now),
      });
      if (issueError) { errors++; continue; }
      if (request?.id) refundIssued++;
      // Actual refund messages are retried below; no fictional return email.
      continue;
    }
    if (!o.customer_email || !TWILIO_ENABLED || manual.dry_run) continue;
    let field: string | null = null;
    let template: { subject: string; html: string } | null = null;
    if (nowBH >= m.attempt2Fail && !o.delivery_second_failed_email_sent_at) {
      field = "delivery_second_failed_email_sent_at"; template = tplFailed(o, code, 2);
    } else if (nowBH >= m.attempt1Fail && nowBH < m.attempt2Fail && !o.delivery_failed_email_sent_at) {
      field = "delivery_failed_email_sent_at"; template = tplFailed(o, code, 1);
    } else if (nowBH >= m.arrivalAtCity && nowBH < m.attempt1Fail && !o.delivery_arrival_email_sent_at) {
      field = "delivery_arrival_email_sent_at"; template = tplArrival(o, code);
    }
    if (!field || !template) continue;
    if (arrivalSent + failedSent + secondFailedSent >= limit) continue;
    // Recheck only due notices: querying every future order exhausted the HTTP deadline.
    const { data: current, error: currentError } = await supabase.from("orders").select("status,delivered_at").eq("id", o.id).single();
    if (currentError) { errors++; continue; }
    if (current.status !== "paid" || current.delivered_at) continue;
    const ok = await sendEmail(o, template.subject, template.html, field);
    if (!ok) { errors++; continue; }
    const { error: updateError } = await supabase.from("orders").update({ [field]: now.toISOString() }).eq("id", o.id).eq("status", "paid").is("delivered_at", null);
    if (updateError) { errors++; continue; }
    if (field === "delivery_arrival_email_sent_at") arrivalSent++;
    else if (field === "delivery_failed_email_sent_at") failedSent++;
    else secondFailedSent++;
  }
  // Retry the exact per-transaction refund notice, independently of canceled payment status.
  if (!manual.dry_run && TWILIO_ENABLED) {
    const { data: pending, error: retryError } = await supabase.from("refund_requests")
      .select("id,order_id,previous_status,deadline_at,orders!inner(*)")
      .is("email_sent_at", null)
      .eq("orders.is_test", false).order("created_at", { ascending: true }).limit(limit);
    if (retryError) errors++;
    for (const request of pending ?? []) {
      const order = Array.isArray(request.orders) ? request.orders[0] : request.orders;
      if (!order || order.delivered_at || order.status !== "canceled") continue;
      const ok = await sendRefundEmail(order, request);
      if (!ok) { errors++; continue; }
      const { error } = await supabase.from("refund_requests").update({ email_sent_at: now.toISOString() }).eq("id", request.id);
      if (error) errors++; else refundSent++;
    }
  }
  return jsonResponse({ ok: errors === 0, dry_run: Boolean(manual.dry_run), candidates: orders?.length ?? 0, arrivalSent, failedSent, secondFailedSent, refundIssued, refundSent, historicalReview, errors });
});
