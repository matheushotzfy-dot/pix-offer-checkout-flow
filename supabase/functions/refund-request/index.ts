import { emailLayout, emailParagraph, emailOrderLinks } from "../_shared/email-layout.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { refundItems, validRefundQuery, REFUND_REASONS, REFUND_TERMS_VERSION } from "../_shared/refund-rules.ts";
import { makeRefundProof, checkRefundProof } from "../_shared/refund-proof.ts";
import { refundDeadline } from "../_shared/refund-deadline.ts";
import { sendRefundEmail } from "../_shared/refund-email.ts";
import { TWILIO_ENABLED } from "../_shared/email-sender.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { refundIntakeReceipt } from "../_shared/refund-intake.ts";
import { refundEligibility } from "../_shared/refund-eligibility.ts";
import { refundPublicReceipt, REFUND_RECEIPT_COLUMNS } from "../_shared/refund-stage.ts";
import { normalizePixKey, PIX_KEY_TYPES } from "../_shared/pix-key.ts";
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lookup"), query: z.string().trim().max(36).refine(validRefundQuery, "Informe um CPF ou código de compra válido"), access_token: z.string().max(200).optional() }),
  z.object({ action: z.literal("submit"), order_id: z.string().uuid(), proof: z.string().max(150), access_token: z.string().min(20).max(200), type: z.enum(["cancelamento", "reembolso"]), reason: z.enum(REFUND_REASONS), details: z.string().trim().max(2000).default(""), accepted: z.literal(true), terms_version: z.literal(REFUND_TERMS_VERSION) }),
  z.object({ action: z.literal("request_review"), order_id: z.string().uuid(), proof: z.string().max(150), type: z.enum(["cancelamento", "reembolso"]), reason: z.enum(REFUND_REASONS), details: z.string().trim().max(2000).default(""), accepted: z.literal(true), terms_version: z.literal(REFUND_TERMS_VERSION) }),
  z.object({ action: z.literal("approve"), intake_id: z.string().uuid(), confirmed: z.literal(true) }),
  z.object({ action: z.literal("verify_email"), order_id: z.string().uuid(), proof: z.string().max(150) }),
  z.object({ action: z.literal("complete"), request_id: z.string().uuid(), reference: z.string().trim().min(3).max(200), confirmed: z.literal(true) }),
  z.object({ action: z.literal("retry_email"), request_id: z.string().uuid() }),
  z.object({ action: z.literal("pix_key"), order_id: z.string().uuid(), proof: z.string().max(150), cpf: z.string().trim().max(14), type: z.enum(PIX_KEY_TYPES), key: z.string().trim().min(5).max(140) }),
  z.object({ action: z.literal("admin_issue"), order_id: z.string().uuid(), reason: z.string().trim().min(3).max(500), confirmed: z.literal(true) }),
]);
const columns = "id,items,store_id,offer_type,quantity,colors,amount_cents,status,delivered_at,created_at,purchase_event_sent_at,address_state,upsell_kit,upsell_kit_flash,upsell_bottle,upsell_clarinha,upsell_spray,brush_units,postsell_kit,postsell_spray,is_test";
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Confira os campos e aceite os termos antes de continuar." }, 400);
  const url = Deno.env.get("SUPABASE_URL"), secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !secret) return json({ error: "Serviço indisponível. Tente novamente." }, 503);
  const db = createClient(url, secret);
  const body = parsed.data;
  try {
    if (body.action === "lookup") {
      let query = db.from("orders").select(`${columns},access_token`).order("created_at", { ascending: false }).limit(50);
      const digits = body.query.replace(/\D/g, "");
      if (/^[\d.\-]+$/.test(body.query) && digits.length === 11) {
        const masked = digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
        query = query.or(`customer_cpf.eq.${digits},customer_cpf.eq.${masked}`);
      } else if (body.query.length === 36) query = query.eq("id", body.query.toLowerCase());
      else {
        const code = body.query.toLowerCase();
        query = query.gte("id", `${code}-0000-0000-0000-000000000000`).lte("id", `${code}-ffff-ffff-ffff-ffffffffffff`);
      }
      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) return json({ error: "Nenhuma compra encontrada. Confira o CPF ou código informado." }, 404);
      const { data: requests, error: requestError } = await db.from("refund_requests").select(REFUND_RECEIPT_COLUMNS).in("order_id", data.map(o => o.id));
      if (requestError) throw requestError;
      const { data: intakes, error: intakeError } = await db.from("refund_intakes").select("id,order_id,status,deadline_at,created_at,previous_status").in("order_id", data.map(o => o.id)).eq("status", "requested");
      if (intakeError) throw intakeError;
      return json({ purchases: await Promise.all(data.map(async o => ({ id: o.id, created_at: o.created_at, amount_cents: o.amount_cents, status: o.status, items: refundItems(o), code: o.id.slice(0, 8).toUpperCase(), proof: await makeRefundProof(o.id, secret), verified: Boolean(body.access_token && body.access_token === o.access_token), ...refundEligibility(o), request: (() => { const own = requests?.find(r => r.order_id === o.id); return own ? refundPublicReceipt(own) : null; })() ?? (() => { const intake = intakes?.find(r => r.order_id === o.id); return intake ? refundIntakeReceipt(intake) : null; })() }))) });
    }
    if (body.action === "pix_key") {
      // A chave fica presa ao pedido exato da consulta: prova assinada + CPF da compra, uma única vez.
      if (!await checkRefundProof(body.proof, body.order_id, secret)) return json({ error: "Sua consulta expirou. Busque o pedido novamente." }, 403);
      const key = normalizePixKey(body.type, body.key);
      if (!key) return json({ error: "Chave PIX inválida para o tipo escolhido. Confira e tente novamente." }, 400);
      const { data: saved, error } = await db.rpc("submit_refund_pix_key", { p_order_id: body.order_id, p_cpf: body.cpf, p_type: body.type, p_key: key, p_deadline: refundDeadline(new Date()) });
      if (error || !saved) {
        const message = error?.message ?? "";
        if (message.includes("CPF não confere")) return json({ error: "O CPF informado não é o desta compra." }, 403);
        if (message.includes("Chave já cadastrada")) return json({ error: "Já existe uma chave PIX cadastrada para este reembolso." }, 409);
        if (message.includes("Chave não solicitada")) return json({ error: "Este reembolso não está aguardando uma nova chave PIX." }, 409);
        return json({ error: "Não foi possível cadastrar a chave. Busque o pedido novamente." }, 409);
      }
      return json({ request: refundPublicReceipt(saved) });
    }
    if (body.action === "request_review") {
      // A lookup capability permits intake only, never cancellation or mail dispatch.
      if (!await checkRefundProof(body.proof, body.order_id, secret)) return json({ error: "Sua consulta expirou. Busque o pedido novamente." }, 403);
      const { data: intake, error } = await db.rpc("request_refund_review", { p_order_id: body.order_id, p_type: body.type, p_reason: body.reason, p_details: body.details, p_terms: body.terms_version, p_deadline: refundDeadline(new Date()) });
      if (error || !intake) return json({ error: "Solicitação já emitida ou pedido encerrado. Busque novamente para conferir." }, 409);
      return json({ request: refundIntakeReceipt(intake), email_sent: false });
    }
    if (body.action === "complete" || body.action === "retry_email" || body.action === "approve" || body.action === "admin_issue") {
      const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      const { data: auth, error: authError } = await db.auth.getUser(bearer);
      if (authError || !auth.user) return json({ error: "Entre no painel para continuar." }, 401);
      const { data: allowed, error: roleError } = await db.rpc("has_role", { _user_id: auth.user.id, _role: "admin" });
      if (roleError || allowed !== true) return json({ error: "Acesso restrito ao administrador." }, 403);
      if (body.action === "admin_issue") {
        // O administrador paga a devolução por fora; a RPC trava o pedido e recusa só o que já tem reembolso.
        const { data: request, error } = await db.rpc("admin_issue_refund", { p_order_id: body.order_id, p_reason: body.reason, p_admin_id: auth.user.id, p_deadline: refundDeadline(new Date()) });
        if (error || !request) {
          const known = ["Reembolso já emitido", "Pedido não disponível para reembolso", "Pedido não encontrado"].find((m) => error?.message?.includes(m));
          return json({ error: known ? `${known}.` : "Não foi possível emitir o reembolso. Atualize a lista e tente de novo." }, 409);
        }
        const { data: order } = await db.from("orders").select(`${columns},customer_email,access_token`).eq("id", request.order_id).single();
        let emailSent = Boolean(request.email_sent_at);
        if (order && !emailSent) {
          emailSent = await sendRefundEmail(order, request);
          if (emailSent) await db.from("refund_requests").update({ email_sent_at: new Date().toISOString() }).eq("id", request.id);
        }
        return json({ ok: true, request_id: request.id, email_sent: emailSent });
      }
      if (body.action === "approve") {
        const { data: request, error } = await db.rpc("approve_refund_intake", { p_intake_id: body.intake_id, p_admin_id: auth.user.id });
        if (error || !request) return json({ error: "Não foi possível aprovar. Atualize a lista e confira o pedido." }, 409);
        const { data: order } = await db.from("orders").select(`${columns},customer_email,access_token`).eq("id", request.order_id).single();
        let emailSent = Boolean(request.email_sent_at);
        if (order && !emailSent) {
          emailSent = await sendRefundEmail(order, request);
          if (emailSent) await db.from("refund_requests").update({ email_sent_at: new Date().toISOString() }).eq("id", request.id);
        }
        return json({ ok: true, email_sent: emailSent });
      }
      if (body.action === "complete") {
        const { error } = await db.rpc("complete_refund_request", { p_request_id: body.request_id, p_reference: body.reference, p_admin_id: auth.user.id });
        if (error) throw error;
        return json({ ok: true });
      }
    }
    let deliveryCutoff: string | null = null;
    let paymentReference: string | null = null;
    if (body.action === "submit" || body.action === "verify_email") {
      if (!await checkRefundProof(body.proof, body.order_id, secret)) return json({ error: "Sua consulta expirou. Busque o pedido novamente." }, 403);
      const { data: ownership, error } = await db.from("orders").select("access_token,customer_email,status,delivered_at,created_at,purchase_event_sent_at,address_state").eq("id", body.order_id).single();
      if (error || !ownership) return json({ error: "Pedido não encontrado." }, 404);
      if (body.action === "submit" && body.access_token !== ownership.access_token) return json({ error: "Confirme sua compra pelo link enviado ao e-mail cadastrado." }, 403);
      if (body.action === "submit") {
        const eligibility = refundEligibility(ownership);
        const { data: existing, error: existingError } = await db.from("refund_requests").select("id").eq("order_id", body.order_id).maybeSingle();
        if (existingError) throw existingError;
        if (!existing && !eligibility.eligible) return json({ error: eligibility.blocked_reason }, 409);
        deliveryCutoff = eligibility.absence_refund_at;
        paymentReference = ownership.purchase_event_sent_at ?? ownership.created_at;
      }
      if (body.action === "verify_email") {
        if (!TWILIO_ENABLED) return json({ error: "O envio está indisponível. Use o link original da compra." }, 503);
        const { SITE_URL } = await import("../_shared/shipping-brand.ts");
        const { FROM_EMAIL, REPLY_TO } = await import("../_shared/email-sender.ts");
        const code = body.order_id.slice(0, 8).toUpperCase();
        const link = `${SITE_URL}/reembolso/${code}?t=${encodeURIComponent(ownership.access_token)}`;
        const links = emailOrderLinks(body.order_id, ownership.access_token);
        const html = emailLayout({
          title: "Acesse sua solicitação", eyebrow: "Cancelamento e reembolso", tone: "refund",
          code, preview: `Acesse o formulário de cancelamento e reembolso do pedido ${code}.`,
          trackingUrl: links.tracking, refundUrl: link, refundLabel: "Continuar solicitação de reembolso",
          body: emailParagraph(`Para solicitar cancelamento ou reembolso do pedido <strong>${code}</strong>, abra o formulário pelo botão abaixo.`)
            + emailParagraph("Nenhum cancelamento foi realizado ainda. Se não foi você, ignore este e-mail."),
        });
        const response = await sendSiteEmail({ from: FROM_EMAIL, reply_to: REPLY_TO, to: [ownership.customer_email], subject: `Confirme sua solicitação — pedido ${code}`, text: `Vivenpro\n\nPara solicitar o cancelamento ou reembolso do pedido ${code}, abra: ${link}\nRastrear pedido: ${links.tracking}\n\nNenhum cancelamento foi realizado ainda. Se não foi você, ignore este e-mail.`, html });
        if (!response.ok) { console.error("refund verification email failed", response.status); return json({ error: "Não foi possível enviar o link. Tente novamente." }, 502); }
        return json({ ok: true });
      }
    }
    const requestResult = body.action === "submit"
      ? await db.rpc("submit_refund_before_absence_return", { p_order_id: body.order_id, p_type: body.type, p_reason: body.reason, p_details: body.details, p_terms: body.terms_version, p_deadline: refundDeadline(new Date()), p_absence_refund_at: deliveryCutoff, p_payment_reference: paymentReference })
      : await db.from("refund_requests").select("*").eq("id", body.request_id).single();
    if (requestResult.error || !requestResult.data) return json({ error: "Não foi possível registrar. Busque a compra novamente para conferir a etapa de entrega e a situação do pedido." }, 409);
    const request = requestResult.data;
    let emailSent = Boolean(request.email_sent_at);
    if (!emailSent) {
      const { data: order, error } = await db.from("orders").select(`${columns},customer_email,access_token`).eq("id", request.order_id).single();
      if (!error && order) {
        emailSent = await sendRefundEmail(order, request);
        if (emailSent) await db.from("refund_requests").update({ email_sent_at: new Date().toISOString() }).eq("id", request.id);
      }
    }
    return json({ request: refundPublicReceipt(request), email_sent: emailSent });
  } catch (error) {
    console.error("refund request failed", error instanceof Error ? error.name : "unknown");
    return json({ error: "Não foi possível concluir agora. Tente novamente." }, 500);
  }
});