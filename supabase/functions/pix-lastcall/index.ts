import { emailLayout, emailOrderLinks, emailProduct, emailParagraph, emailNotice, escapeEmail, emailTheme } from "../_shared/email-layout.ts";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { sendSiteEmail } from "../_shared/site-email.ts";
import { orderBaseUnits, kitOrderLabel, hasFiveBump, fiveOrderLabel } from "../_shared/umbrella-bump.ts";
import { emailHeaders } from "../_shared/email-headers.ts";
import { legacyStoreClosed } from "../_shared/legacy-store.ts";
// Edge function: pix-lastcall
// Envia um e-mail de "última chance" (2ª tentativa) via Twilio para pedidos com PIX
// gerado e NÃO pago em um dia específico (padrão: ontem, fuso America/Sao_Paulo).
// Idempotente — usa orders.pix_lastcall_email_sent_at para não repetir envio.
// Uso: POST /pix-lastcall?days_ago=1&limit=500[&dry_run=1][&to_override=email]
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

import { FROM_EMAIL, REPLY_TO, TWILIO_ENABLED } from "../_shared/email-sender.ts";
import { SITE_URL, brushExtra } from "../_shared/shipping-brand.ts";

const OFFER_TITLES: Record<string, string> = {
  single: "Vivenpro · 1 guarda-chuva dobrável",
  duo: "Vivenpro · 2 guarda-chuvas dobráveis",
  trio: "Vivenpro · 3 guarda-chuvas dobráveis",
  mega: "Vivenpro · 5 guarda-chuvas dobráveis",
};

const OFFER_BY_QUANTITY: Record<number, string> = { 1: "single", 2: "duo", 3: "trio", 4: "mega", 5: "mega" };

function money(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Quantidade do combo em si (a coluna quantity inclui o frasco do order bump). */
function baseQuantity(order: any): number {
  return orderBaseUnits(order);
}

function resolveOffer(order: any): string {
  const t = String(order?.offer_type || "");
  if (OFFER_TITLES[t]) return t;
  return OFFER_BY_QUANTITY[baseQuantity(order)] ?? "single";
}

function buildHtml(order: Record<string, unknown>) {
  const links = emailOrderLinks(String(order.id), String(order.access_token ?? ""));
  const firstName = String(order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  return emailLayout({
    title: "Seu pedido espera por você", eyebrow: "Lembrete de pagamento", tone: "warning",
    preview: `${firstName}, o pagamento do pedido ${links.code} continua pendente.`,
    code: links.code, trackingUrl: links.tracking, refundUrl: links.refund,
    primaryAction: { label: "Retomar meu pagamento PIX", url: links.payment },
    body: emailParagraph(`Olá, <strong>${escapeEmail(firstName)}</strong>! O PIX do seu pedido ainda não foi confirmado. Confira sua compra e retome o pagamento no site da Vivenpro.`)
      + emailProduct(order)
      + emailNotice("Feito para acompanhar seu dia", "Guarda-chuva dobrável, leve e impermeável.<br>Abertura automática no botão e cabo gancho mosquetão.<br>Garantia de 7 dias.")
      + (order.pix_code ? emailNotice("PIX copia e cola", `<div style="font-family:Consolas,monospace;font-size:11px;word-break:break-all;overflow-wrap:anywhere;color:${emailTheme.foreground};">${escapeEmail(order.pix_code)}</div>`) : "")
      + emailParagraph("O rastreio será atualizado após a confirmação do pagamento. Se já pagou, ignore este lembrete e aguarde a confirmação."),
  });
}

function buildText(order: any) {
  const offer = resolveOffer(order);
  const orderCode = String(order.id).slice(0, 8).toUpperCase();
  const firstName = (order.customer_name || "").trim().split(/\s+/)[0] || "cliente";
  const checkoutUrl = `${SITE_URL}/pix/${order.id}?t=${encodeURIComponent(order.access_token || "")}`;
  return `Oi ${firstName},

O PIX do seu pedido ${orderCode} ainda nao foi confirmado. Confira sua compra e retome o pagamento pelo site.

${OFFER_TITLES[offer]}
Quantidade: ${baseQuantity(order)}${order.upsell_bottle ? "\n+ Item extra - R$ 14,99" : ""}${order.upsell_kit ? `\n${kitOrderLabel(order)}` : ""}${hasFiveBump(order) ? `\n${fiveOrderLabel(order)}` : ""}${order.upsell_spray ? "\n+ Oferta complementar" : ""}${brushExtra(order) ? `\n${brushExtra(order)}` : ""}
Valor: ${money(order.amount_cents)}

Retomar pagamento: ${checkoutUrl}
Rastrear pedido: ${SITE_URL}/rastreio/${orderCode}
Cancelamento e reembolso: ${SITE_URL}/reembolso/${orderCode}?t=${encodeURIComponent(order.access_token || "")}
${order.pix_code ? `\nPIX copia e cola:\n${order.pix_code}\n` : ""}
Garantia de 7 dias.

Vivenpro
${SITE_URL}
`;
}

async function sendOne(order: any, toOverride?: string): Promise<{ ok: boolean; detail?: string }> {
  const orderCode = String(order.id).slice(0, 8).toUpperCase();
  const firstName = (order.customer_name || "").trim().split(/\s+/)[0] || "";
  const res = await sendSiteEmail({
      from: FROM_EMAIL,
      to: [toOverride || order.customer_email],
      reply_to: REPLY_TO,
      subject: `${firstName ? firstName + ", " : ""}seu pedido ${orderCode} aguarda pagamento`,
      html: buildHtml(order),
      text: buildText(order),
      headers: emailHeaders(`lastcall-${order.id}`, REPLY_TO),
      tags: [{ name: "type", value: "pix_lastcall" }],
    });
  if (!res.ok) {
    const detail = await res.text();
    console.error("pix-lastcall Twilio failed", res.status, detail, "order", order.id);
    return { ok: false, detail: `${res.status} ${detail.slice(0, 160)}` };
  }
  return { ok: true };
}

const ORDER_FIELDS =
  "id, access_token, offer_type, quantity, amount_cents, colors, upsell_kit5, upsell_kit5_flash, upsell_bottle, upsell_kit, upsell_spray, brush_units, brush_cents, brush_mode, customer_name, customer_email, pix_code, created_at";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Tracking-only platform: no PIX notice or reminder is ever sent (owner's rule).
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (!await authorizeEmailRequest(req)) return jsonResponse({ error: "Unauthorized" }, 401);

  if (!TWILIO_ENABLED) return jsonResponse({ ok: true, skipped: "email_disabled" });


  const url = new URL(req.url);
  const daysAgo = Math.min(Math.max(Number(url.searchParams.get("days_ago") ?? 1), 0), 30);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 500), 2000);
  const dryRun = url.searchParams.get("dry_run") === "1";
  const toOverride = url.searchParams.get("to_override") ?? undefined;
  const force = url.searchParams.get("force") === "1";

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );


  // Janela = o dia inteiro (00:00–23:59:59 BRT, UTC-3) de daysAgo dias atrás.
  const BRT_OFFSET_MS = 3 * 3600 * 1000;
  const brtNow = new Date(Date.now() - BRT_OFFSET_MS);
  const dayStartBrt = new Date(brtNow);
  dayStartBrt.setUTCHours(0, 0, 0, 0);
  dayStartBrt.setUTCDate(dayStartBrt.getUTCDate() - daysAgo);
  const startUtc = new Date(dayStartBrt.getTime() + BRT_OFFSET_MS).toISOString();
  const endUtc = new Date(dayStartBrt.getTime() + BRT_OFFSET_MS + 24 * 3600 * 1000).toISOString();

  let q = supabase
    .from("orders")
    .select(ORDER_FIELDS)
    .in("status", ["waiting_payment", "pending"])
    .eq("is_test", false)
    .eq("postsell_kit", false)
    .eq("postsell_spray", false)
    .is("parent_order_id", null)
    .not("customer_email", "is", null)
    .gte("created_at", startUtc)
    .lt("created_at", endUtc)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (!force) q = q.is("pix_lastcall_email_sent_at", null);

  const { data, error } = await q;
  if (error) return jsonResponse({ error: "query failed", details: error.message }, 500);

  const orders = data ?? [];

  // Um e-mail por destinatário (evita duplicar quando o cliente gerou vários PIX).
  const seen = new Set<string>();
  const targets = orders.filter((o: any) => {
    const key = String(o.customer_email).trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (dryRun) {
    return jsonResponse({
      ok: true, dry_run: true, window: { startUtc, endUtc },
      candidates: orders.length, unique_recipients: targets.length,
    });
  }

  const stats = { sent: 0, failed: 0, errors: [] as string[] };

  for (const o of targets) {
    const result = await sendOne(o, toOverride);
    if (result.ok) {
      stats.sent++;
      if (!toOverride) {
        await supabase.from("orders")
          .update({ pix_lastcall_email_sent_at: new Date().toISOString() })
          .eq("id", o.id);
      }
    } else {
      stats.failed++;
      if (stats.errors.length < 10) stats.errors.push(`${o.id}: ${result.detail}`);
    }
    // Twilio: ~2 req/s. 600ms mantém folga sem estourar rate limit.
    await new Promise((r) => setTimeout(r, 600));
  }

  console.log("pix-lastcall done", { window: startUtc, candidates: orders.length, ...stats });
  return jsonResponse({ ok: true, window: { startUtc, endUtc }, candidates: orders.length, unique_recipients: targets.length, ...stats });
});
