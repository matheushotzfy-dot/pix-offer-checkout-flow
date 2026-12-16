// Aggregates sales analytics for the admin dashboard.
// Auth: Bearer JWT + admin role in user_roles.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { umbrellaBumpPriceCents } from "../_shared/umbrella-bump.ts";
import { printedKitMetrics } from "../_shared/printed-kit-metrics.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface Body {
  from: string;
  to: string;
  offer?: string | null;
  utmSource?: string | null;
  state?: string | null;
}

const parseDevice = (ua: string | null | undefined): { device: string; os: string } => {
  if (!ua) return { device: "Desconhecido", os: "Desconhecido" };
  const u = ua.toLowerCase();
  if (/ipad/.test(u)) return { device: "Tablet", os: "iOS" };
  if (/iphone|ipod/.test(u)) return { device: "Mobile", os: "iOS" };
  if (/android/.test(u)) return { device: /mobile/.test(u) ? "Mobile" : "Tablet", os: "Android" };
  if (/windows|macintosh|linux|cros/.test(u)) return { device: "Desktop", os: /windows/.test(u) ? "Windows" : /mac/.test(u) ? "macOS" : "Linux" };
  return { device: "Outro", os: "Outro" };
};

const inc = <K extends string>(m: Map<K, { revenue: number; orders: number }>, k: K, cents: number) => {
  const cur = m.get(k) || { revenue: 0, orders: 0 };
  cur.revenue += cents;
  cur.orders += 1;
  m.set(k, cur);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.slice(7);

    const authed = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Resolve o usuário do token. `getClaims` valida a assinatura localmente e pode
    // recusar tokens com `iat` alguns segundos no futuro (skew de relógio entre o
    // Auth e o runtime da função) — nesse caso caímos para a validação remota via
    // Admin API, que tolera o skew. Só depois de as duas falharem devolvemos 401.
    let userId: string | null = null;
    try {
      const { data: claimsData } = await authed.auth.getClaims(token);
      if (claimsData?.claims?.sub) {
        userId = claimsData.claims.sub as string;
      }
    } catch (_) { /* fallback abaixo */ }
    if (!userId) {
      const { data: userData } = await admin.auth.getUser(token);
      userId = userData?.user?.id ?? null;
    }
    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: roleRow } = await admin
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }


    const body: Body = req.method === "POST" ? await req.json() : {} as Body;
    const from = body.from || new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
    const to = body.to || new Date().toISOString();
    const offerFilter = body.offer && body.offer !== "all" ? body.offer : null;
    const utmFilter = body.utmSource && body.utmSource !== "all" ? body.utmSource : null;
    const stateFilter = body.state && body.state !== "all" ? body.state : null;

    // previous period for deltas
    const spanMs = new Date(to).getTime() - new Date(from).getTime();
    const prevFrom = new Date(new Date(from).getTime() - spanMs).toISOString();
    const prevTo = from;

    // Paginação completa: o histórico cresce indefinidamente, então lemos em
    // páginas de 1000 (limite do PostgREST) até esgotar o período pedido.
    const COLS = "id, status, amount_cents, offer_type, quantity, colors, upsell_bottle, upsell_clarinha, upsell_kit, upsell_kit_flash, upsell_kit5, upsell_kit5_flash, upsell_spray, brush_units, brush_cents, brush_mode, postsell_kit, postsell_spray, is_test, parent_order_id, shipping_method, address_state, address_city, user_agent, utm_source, utm_medium, utm_campaign, utm_content, utm_term, src, sck, fbc, customer_name, created_at, updated_at, confirmation_email_sent_at";
    type Row = Record<string, any>;
    const rows: Row[] = [];
    const PAGE = 1000;
    for (let page = 0; page < 200; page++) {
      const { data: chunk, error } = await admin.from("orders")
        .select(COLS)
        .gte("created_at", prevFrom)
        .lte("created_at", to)
        .order("created_at", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw error;
      if (!chunk || chunk.length === 0) break;
      rows.push(...chunk);
      if (chunk.length < PAGE) break;
    }
    // NOTE: offer/utm/state filters are applied in-memory below, so filter dropdowns
    // (utmSources / states) still reflect the FULL universe for the selected period.


    const passFilters = (r: { offer_type: string | null; utm_source: string | null; address_state: string | null; is_test?: boolean | null }) => {
      // Pedidos de teste (gerados nas validações internas) nunca entram nos números.
      if (r.is_test === true) return false;
      if (offerFilter && r.offer_type !== offerFilter) return false;
      if (utmFilter && r.utm_source !== utmFilter) return false;
      if (stateFilter && r.address_state !== stateFilter) return false;
      return true;
    };

    const fromMs = new Date(from).getTime();
    const toMs = new Date(to).getTime();
    const inRange = (r: { created_at: string }) => {
      const t = new Date(r.created_at).getTime();
      return t >= fromMs && t <= toMs;
    };

    const cur = (rows ?? []).filter((r) => inRange(r) && passFilters(r));
    const prev = (rows ?? []).filter((r) => {
      const t = new Date(r.created_at).getTime();
      return t >= new Date(prevFrom).getTime() && t < fromMs && passFilters(r);
    });

    const kpisFor = (arr: typeof cur) => {
      // A oferta pós-PIX (hoje o Spray Firminha) NÃO é uma venda nova: é um adicional
      // de quem já comprou. Entra só como receita, nunca como pedido/PIX no funil —
      // senão conversão e ticket médio ficam distorcidos.
      const isKitChild = (r: { postsell_kit?: boolean; postsell_spray?: boolean }) =>
        r.postsell_kit === true || r.postsell_spray === true;
      const main = arr.filter((r) => !isKitChild(r));
      const kitRevenue = arr
        .filter((r) => isKitChild(r) && r.status === "paid")
        .reduce((s, r) => s + (r.amount_cents || 0), 0);
      const paid = main.filter((r) => r.status === "paid");
      const failed = main.filter((r) => r.status === "refunded" || r.status === "failed" || r.status === "cancelled");
      const revenue = paid.reduce((s, r) => s + (r.amount_cents || 0), 0) + kitRevenue;
      const orders = paid.length;
      // Every order starts as a PIX, so total PIX generated = total orders in the window
      // (regardless of final status). This matches the true funnel and avoids 100% conv
      // artifacts caused by paid rows no longer being "pending".
      const pixGenerated = main.length;
      const ticket = orders > 0 ? revenue / orders : 0;
      const conv = pixGenerated > 0 ? orders / pixGenerated : 0;
      return { revenue, orders, pixGenerated, ticket, conv, refunds: failed.length };
    };


    const k = kpisFor(cur);
    const kp = kpisFor(prev);
    const delta = (a: number, b: number) => (b > 0 ? (a - b) / b : a > 0 ? 1 : 0);

    // Brasília day boundary (BRT, UTC-3, no DST).
    const now = new Date();
    const brtNow = new Date(now.getTime() - 3 * 3600_000);
    const brtStart = new Date(Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate())).getTime() + 3 * 3600_000;
    // "Hoje" cards are ALWAYS anchored on the BRT calendar day — independent of the selected
    // filter window — and count by the moment the payment was confirmed (updated_at).
    const { data: todayRows } = await admin
      .from("orders")
      .select("amount_cents, status, updated_at")
      .eq("status", "paid")
      .gte("updated_at", new Date(brtStart).toISOString())
      .limit(100000);
    const todayPaid = todayRows ?? [];
    const revenueToday = todayPaid.reduce((s, r) => s + (r.amount_cents || 0), 0);
    const ordersToday = todayPaid.length;

    const kpis = {
      revenue: { value: k.revenue, delta: delta(k.revenue, kp.revenue) },
      orders: { value: k.orders, delta: delta(k.orders, kp.orders) },
      ticket: { value: k.ticket, delta: delta(k.ticket, kp.ticket) },
      pixGenerated: { value: k.pixGenerated, delta: delta(k.pixGenerated, kp.pixGenerated) },
      conv: { value: k.conv, delta: delta(k.conv, kp.conv) },
      revenueToday: { value: revenueToday, delta: 0 },
      ordersToday: { value: ordersToday, delta: 0 },
      refunds: { value: k.refunds, delta: delta(k.refunds, kp.refunds) },
    };

    // Timeseries — daily if span > 2 days, hourly otherwise. Buckets in BRT.
    const useHourly = spanMs <= 2 * 86_400_000;
    const bucketKey = (iso: string) => {
      const d = new Date(iso);
      const brt = new Date(d.getTime() - 3 * 3600_000);
      if (useHourly) return `${brt.toISOString().slice(0, 13)}:00`;
      return brt.toISOString().slice(0, 10);
    };
    const tsMap = new Map<string, { revenue: number; orders: number; pix: number }>();
    for (const r of cur) {
      const key = bucketKey(r.status === "paid" ? r.updated_at : r.created_at);
      const b = tsMap.get(key) || { revenue: 0, orders: 0, pix: 0 };
      if (r.status === "paid") { b.revenue += r.amount_cents || 0; b.orders += 1; }
      b.pix += 1;
      tsMap.set(key, b);
    }
    const timeseries = Array.from(tsMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([bucket, v]) => ({ bucket, ...v }));

    // By state / city / offer / device / hour-dow
    const byStateMap = new Map<string, { revenue: number; orders: number }>();
    const byCityMap = new Map<string, { revenue: number; orders: number; state: string }>();
    const byOfferMap = new Map<string, { revenue: number; orders: number }>();
    const byDeviceMap = new Map<string, { revenue: number; orders: number }>();
    const byOsMap = new Map<string, { revenue: number; orders: number }>();
    // "dow-hour" -> { pix (todos os pedidos criados), paid, revenue }
    const hourDowMap = new Map<string, { pix: number; paid: number; revenue: number }>();
    const utmMap = new Map<string, { revenue: number; orders: number; source: string; medium: string; campaign: string }>();

    for (const r of cur) {
      if (r.status !== "paid") continue;
      const cents = r.amount_cents || 0;
      inc(byStateMap, r.address_state || "?", cents);
      const cityKey = `${r.address_city || "?"}|${r.address_state || "?"}`;
      const curCity = byCityMap.get(cityKey) || { revenue: 0, orders: 0, state: r.address_state || "?" };
      curCity.revenue += cents; curCity.orders += 1; byCityMap.set(cityKey, curCity);
      inc(byOfferMap, r.offer_type || "?", cents);
      const dv = parseDevice(r.user_agent);
      inc(byDeviceMap, dv.device, cents);
      inc(byOsMap, dv.os, cents);
      const utmKey = `${r.utm_source || "(direto)"}|${r.utm_medium || "-"}|${r.utm_campaign || "-"}`;

      const cu = utmMap.get(utmKey) || { revenue: 0, orders: 0, source: r.utm_source || "(direto)", medium: r.utm_medium || "-", campaign: r.utm_campaign || "-" };
      cu.revenue += cents; cu.orders += 1; utmMap.set(utmKey, cu);
    }

    const mapToArr = <T,>(m: Map<string, T>) => Array.from(m.entries()).map(([key, v]) => ({ key, ...v as object }));

    const byState = mapToArr(byStateMap).sort((a: any, b: any) => b.revenue - a.revenue);
    const byCity = mapToArr(byCityMap).sort((a: any, b: any) => b.revenue - a.revenue).slice(0, 15);
    const byOffer = mapToArr(byOfferMap).sort((a: any, b: any) => b.revenue - a.revenue);
    const byDevice = mapToArr(byDeviceMap).sort((a: any, b: any) => b.revenue - a.revenue);
    const byOs = mapToArr(byOsMap).sort((a: any, b: any) => b.revenue - a.revenue);
    // Heatmap hora × dia: conta TODOS os pedidos (PIX gerado, por created_at) e os
    // pagos (por updated_at, momento da confirmação) para permitir conversão por slot.
    const bumpHourDow = (iso: string, kind: "pix" | "paid", cents: number) => {
      const brt = new Date(new Date(iso).getTime() - 3 * 3600_000);
      const key = `${brt.getUTCDay()}-${brt.getUTCHours()}`;
      const c = hourDowMap.get(key) || { pix: 0, paid: 0, revenue: 0 };
      if (kind === "pix") c.pix += 1;
      else { c.paid += 1; c.revenue += cents; }
      hourDowMap.set(key, c);
    };
    for (const r of cur) {
      bumpHourDow(r.created_at, "pix", 0);
      if (r.status === "paid") bumpHourDow(r.updated_at || r.created_at, "paid", r.amount_cents || 0);
    }
    const hourDow = Array.from(hourDowMap.entries()).map(([k, v]) => {
      const [dow, hour] = k.split("-").map(Number);
      return { dow, hour, count: v.paid, pix: v.pix, paid: v.paid, revenue: v.revenue };
    });
    const utmRanking = mapToArr(utmMap).sort((a: any, b: any) => b.revenue - a.revenue).slice(0, 20);

    // Funil por oferta
    const funnelMap = new Map<string, { pix: number; paid: number; revenue: number }>();
    for (const r of cur) {
      const key = r.offer_type || "?";
      const f = funnelMap.get(key) || { pix: 0, paid: 0, revenue: 0 };
      f.pix += 1;
      if (r.status === "paid") { f.paid += 1; f.revenue += r.amount_cents || 0; }
      funnelMap.set(key, f);
    }
    const funnel = Array.from(funnelMap.entries()).map(([offer, v]) => ({
      offer, ...v, conv: v.pix > 0 ? v.paid / v.pix : 0,
    })).sort((a, b) => b.paid - a.paid);

    // recent paid
    const recentOrders = cur
      .filter((r) => r.status === "paid")
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 25)
      .map((r) => ({
        id: r.id, name: r.customer_name, state: r.address_state, city: r.address_city,
        offer: r.offer_type, amount_cents: r.amount_cents, at: r.updated_at,
        utm_source: r.utm_source, utm_campaign: r.utm_campaign,
      }));

    // Distinct utm sources / states — from the FULL current-period window
    // (ignoring offer/utm/state filters) so dropdowns keep every option available.
    const curUniverse = (rows ?? []).filter(inRange);
    const utmSources = Array.from(new Set(curUniverse.map((r) => r.utm_source).filter(Boolean))) as string[];
    const states = Array.from(new Set(curUniverse.map((r) => r.address_state).filter(Boolean))) as string[];

    // ===== Order bump (+1 frasco R$ 14,99): impacto real em ticket e conversão =====
    // Comparamos pedidos COM e SEM a oferta extra dentro da mesma janela e
    // cruzamos com as impressões/adições registradas em upsell_events.
    const withBump = cur.filter((r) => (r as { upsell_bottle?: boolean }).upsell_bottle === true);
    const withoutBump = cur.filter((r) => (r as { upsell_bottle?: boolean }).upsell_bottle !== true);
    const paidWith = withBump.filter((r) => r.status === "paid");
    const paidWithout = withoutBump.filter((r) => r.status === "paid");
    const sum = (arr: typeof cur) => arr.reduce((s2, r) => s2 + (r.amount_cents || 0), 0);
    const avg = (arr: typeof cur) => (arr.length > 0 ? sum(arr) / arr.length : 0);

    // Contagem de sessões por etapa agregada NO BANCO: a tabela upsell_events passa
    // de 50 mil linhas e trazê-las inteiras para a função causava statement timeout.
    const { data: stageRows, error: stageErr } = await admin.rpc("admin_upsell_stage_counts", {
      p_from: from,
      p_to: to,
    });
    if (stageErr) console.error("admin-metrics stage counts error", stageErr);
    const stageMap = new Map<string, number>(
      ((stageRows ?? []) as { stage: string; sessions: number }[]).map((r) => [r.stage, Number(r.sessions) || 0]),
    );

    const stageSessions = (stage: string) => stageMap.get(stage) ?? 0;


    const impressionSessions = stageSessions("impression");
    const addedSessions = stageSessions("added");
    const removedSessions = stageSessions("removed");
    const submitSessions = stageSessions("checkout_submit");

    const ticketWith = avg(paidWith);
    const ticketWithout = avg(paidWithout);

    const upsell = {
      // Micro-funil na tela
      impressions: impressionSessions,
      adds: addedSessions,
      removes: removedSessions,
      submits: submitSessions,
      clickRate: impressionSessions > 0 ? addedSessions / impressionSessions : 0,
      // Pedidos gerados
      ordersWith: withBump.length,
      ordersWithout: withoutBump.length,
      takeRate: cur.length > 0 ? withBump.length / cur.length : 0,
      // Pagamento
      paidWith: paidWith.length,
      paidWithout: paidWithout.length,
      convWith: withBump.length > 0 ? paidWith.length / withBump.length : 0,
      convWithout: withoutBump.length > 0 ? paidWithout.length / withoutBump.length : 0,
      // Ticket médio e receita incremental
      ticketWith,
      ticketWithout,
      ticketLift: ticketWithout > 0 ? (ticketWith - ticketWithout) / ticketWithout : 0,
      incrementalRevenue: paidWith.length * 1499,
      revenueWith: sum(paidWith),
      revenueWithout: sum(paidWithout),
    };

    // Revenue uses each order's charged price, preserving historical purchases.
    // Duas perguntas: (1) quantas pessoas levam o kit e quanto ele fatura;
    // (2) o bloco atrapalha? Para isso medimos, POR SESSÃO, quem chegou na tela
    // de dados, viu o kit, e seguiu (checkout_submit) ou saiu sem gerar PIX.
    // Só conta quem marcou o bump na tela — o kit aceito na oferta relâmpago
    // (R$ 19,99) tem bloco próprio logo abaixo.
    const isChild = (r: Row) => r.postsell_kit === true || r.postsell_spray === true;
    const withKit = cur.filter((r) => r.upsell_kit === true && r.upsell_kit_flash !== true);
    const withoutKit = cur.filter((r) => r.upsell_kit !== true && !isChild(r));
    const paidWithKit = withKit.filter((r) => r.status === "paid");
    const paidWithoutKit = withoutKit.filter((r) => r.status === "paid");

    const { data: kitFunnelRows, error: kitFunnelErr } = await admin.rpc("admin_kit_bump_funnel", {
      p_from: from,
      p_to: to,
    });
    if (kitFunnelErr) console.error("admin-metrics kit funnel error", kitFunnelErr);
    const kf = (Array.isArray(kitFunnelRows) ? kitFunnelRows[0] : kitFunnelRows) as Record<string, number> | null;
    const n = (v: unknown) => Number(v) || 0;

    const kitDataSessions = n(kf?.data_sessions);
    const kitSeen = n(kf?.kit_seen);
    const kitAdded = n(kf?.kit_added);
    const kitRemoved = n(kf?.kit_removed);
    const kitSubmit = n(kf?.submit_total);
    const kitSubmitWith = n(kf?.submit_with_kit);
    const kitSubmitWithout = n(kf?.submit_without_kit);
    const kitAbandon = n(kf?.abandon_total);
    const kitAbandonWith = n(kf?.abandon_with_kit);
    const kitAbandonWithout = n(kf?.abandon_without_kit);

    const kitTicketWith = avg(paidWithKit);
    const kitTicketWithout = avg(paidWithoutKit);
    const kitSessionsWith = kitSubmitWith + kitAbandonWith;
    const kitSessionsWithout = kitSubmitWithout + kitAbandonWithout;
    const formSubmitRate = kitDataSessions > 0 ? kitSubmit / kitDataSessions : 0;
    const formSubmitRateWith = kitSessionsWith > 0 ? kitSubmitWith / kitSessionsWith : 0;
    const formSubmitRateWithout = kitSessionsWithout > 0 ? kitSubmitWithout / kitSessionsWithout : 0;

    const kitBump = {
      // Micro-funil da tela de dados (por sessão)
      dataSessions: kitDataSessions,
      seen: kitSeen,
      adds: kitAdded,
      removes: kitRemoved,
      keptRate: kitSeen > 0 ? (kitAdded - kitRemoved) / kitSeen : 0,
      clickRate: kitSeen > 0 ? kitAdded / kitSeen : 0,
      // Saída da tela de dados
      submits: kitSubmit,
      abandons: kitAbandon,
      formSubmitRate,
      abandonRate: kitDataSessions > 0 ? kitAbandon / kitDataSessions : 0,
      submitRateWithKit: formSubmitRateWith,
      submitRateWithoutKit: formSubmitRateWithout,
      submitRateLift: formSubmitRateWithout > 0 ? (formSubmitRateWith - formSubmitRateWithout) / formSubmitRateWithout : 0,
      sessionsWithKit: kitSessionsWith,
      sessionsWithoutKit: kitSessionsWithout,
      // Pedidos e receita
      ordersWith: withKit.length,
      ordersWithout: withoutKit.length,
      takeRate: withKit.length + withoutKit.length > 0 ? withKit.length / (withKit.length + withoutKit.length) : 0,
      paidWith: paidWithKit.length,
      paidWithout: paidWithoutKit.length,
      convWith: withKit.length > 0 ? paidWithKit.length / withKit.length : 0,
      convWithout: withoutKit.length > 0 ? paidWithoutKit.length / withoutKit.length : 0,
      ticketWith: kitTicketWith,
      ticketWithout: kitTicketWithout,
      ticketLift: kitTicketWithout > 0 ? (kitTicketWith - kitTicketWithout) / kitTicketWithout : 0,
      incrementalRevenue: paidWithKit.reduce((total, r) => total + umbrellaBumpPriceCents(r), 0),
      profit: paidWithKit.reduce((total, r) => total + Math.max(0, umbrellaBumpPriceCents(r) * 0.95 - 169), 0),
      revenueWith: sum(paidWithKit),
      revenueWithout: sum(paidWithoutKit),
    };



    // ===== Oferta relâmpago: Kit Casa Seca por R$ 19,99 =====
    // Modal mostrado ao clicar em "Gerar PIX" para quem NÃO marcou o kit de R$ 29,99.
    const withCla = cur.filter((r) => r.upsell_kit_flash === true);
    const withoutCla = cur.filter((r) => r.upsell_kit_flash !== true && !isChild(r));
    const paidWithCla = withCla.filter((r) => r.status === "paid");
    const paidWithoutCla = withoutCla.filter((r) => r.status === "paid");

    const claImpressions = stageSessions("kitflash_impression");
    const claAdds = stageSessions("kitflash_added");
    const claDeclines = stageSessions("kitflash_declined");
    const claDecided = claAdds + claDeclines;
    const claAbandons = Math.max(0, claImpressions - claDecided);

    const claTicketWith = avg(paidWithCla);
    const claTicketWithout = avg(paidWithoutCla);

    const kitFlash = {
      impressions: claImpressions,
      adds: claAdds,
      declines: claDeclines,
      abandons: claAbandons,
      abandonRate: claImpressions > 0 ? claAbandons / claImpressions : 0,
      decisionRate: claImpressions > 0 ? claDecided / claImpressions : 0,
      clickRate: claImpressions > 0 ? claAdds / claImpressions : 0,
      ordersWith: withCla.length,
      ordersWithout: withoutCla.length,
      takeRate: claImpressions > 0 ? withCla.length / claImpressions : 0,
      paidWith: paidWithCla.length,
      paidWithout: paidWithoutCla.length,
      convWith: withCla.length > 0 ? paidWithCla.length / withCla.length : 0,
      convWithout: withoutCla.length > 0 ? paidWithoutCla.length / withoutCla.length : 0,
      ticketWith: claTicketWith,
      ticketWithout: claTicketWithout,
      ticketLift: claTicketWithout > 0 ? (claTicketWith - claTicketWithout) / claTicketWithout : 0,
      incrementalRevenue: paidWithCla.length * 1999,
      revenueWith: sum(paidWithCla),
      revenueWithout: sum(paidWithoutCla),
    };

    // ===== Oferta Dois no checkout: Spray Firminha (R$ 19,99) =====
    // Modal mostrado ao clicar em "Gerar PIX" para quem marcou o kit de R$ 29,99.
    const withSpray = cur.filter((r) => r.upsell_spray === true);
    const paidWithSpray = withSpray.filter((r) => r.status === "paid");
    const sprayImpr = stageSessions("spray_impression");
    const sprayAdds = stageSessions("spray_added");
    const sprayDeclines = stageSessions("spray_declined");
    const sprayDecided = sprayAdds + sprayDeclines;

    const sprayOffer = {
      impressions: sprayImpr,
      adds: sprayAdds,
      declines: sprayDeclines,
      abandons: Math.max(0, sprayImpr - sprayDecided),
      abandonRate: sprayImpr > 0 ? Math.max(0, sprayImpr - sprayDecided) / sprayImpr : 0,
      decisionRate: sprayImpr > 0 ? sprayDecided / sprayImpr : 0,
      clickRate: sprayImpr > 0 ? sprayAdds / sprayImpr : 0,
      orders: withSpray.length,
      paid: paidWithSpray.length,
      conv: withSpray.length > 0 ? paidWithSpray.length / withSpray.length : 0,
      revenue: paidWithSpray.length * 1999,
      profit: paidWithSpray.length * Math.max(0, 1999 * 0.95 - 169),
    };

    // ===== Oferta pós-pagamento: Spray Firminha (R$ 19,99) =====
    // É um pedido FILHO (postsell_spray = true, parent_order_id preenchido), criado
    // depois do PIX aprovado de quem levou o kit na relâmpago. Elegíveis = pais pagos
    // com o kit relâmpago.
    const kitOrders = cur.filter((r) => isChild(r));
    const kitPaid = kitOrders.filter((r) => r.status === "paid");
    const eligible = cur.filter((r) => !isChild(r) && r.status === "paid" && r.upsell_kit_flash === true);

    const psImpressions = stageSessions("postsell_impression");
    const psAdds = stageSessions("postsell_added");
    const psDeclines = stageSessions("postsell_declined");
    const psAbandonsBeacon = stageSessions("postsell_abandoned");
    const psDecided = psAdds + psDeclines;
    const psAbandons = Math.max(psAbandonsBeacon, Math.max(0, psImpressions - psDecided));

    const postsell = {
      impressions: psImpressions,
      adds: psAdds,
      declines: psDeclines,
      abandons: psAbandons,
      abandonRate: psImpressions > 0 ? psAbandons / psImpressions : 0,
      decisionRate: psImpressions > 0 ? psDecided / psImpressions : 0,
      clickRate: psImpressions > 0 ? psAdds / psImpressions : 0,
      eligible: eligible.length,
      orders: kitOrders.length,
      paid: kitPaid.length,
      takeRate: eligible.length > 0 ? kitOrders.length / eligible.length : 0,
      conv: kitOrders.length > 0 ? kitPaid.length / kitOrders.length : 0,
      revenue: kitPaid.reduce((s, r) => s + (r.amount_cents || 0), 0),
      // Lucro líquido (bruto − 5% − R$ 1,69 por venda).
      profit: kitPaid.reduce((s, r) => s + Math.max(0, (r.amount_cents || 0) * 0.95 - 169), 0),
      // Quanto a oferta adiciona ao ticket médio da operação paga.
      ticketLift:
        eligible.length > 0
          ? kitPaid.reduce((s, r) => s + (r.amount_cents || 0), 0) /
            Math.max(1, eligible.reduce((s, r) => s + (r.amount_cents || 0), 0))
          : 0,
    };


    // ===== Frete escolhido (grátis / PAC R$ 3,99 / SEDEX R$ 12,90) =====
    // shipping_method é gravado no create-order; para pedidos antigos sem a coluna
    // reconstruímos a partir do total (total - oferta - frasco extra).
    // Preços vigentes + tabela legada (antes do reajuste de set/2026), para que
    // pedidos antigos continuem tendo o frete reconstruído corretamente.
    const OFFER_BASES: Record<string, number[]> = {
      single: [1999, 3299, 2699, 2999, 3999], duo: [2999, 4999, 4399, 4499, 5999], trio: [3999, 5999, 5399, 5499, 6999], mega: [4999, 8999, 7399, 8499],
    };
    const shippingKind = (r: Row) => {
      const stored = r.shipping_method;
      if (stored === "free" || stored === "pac" || stored === "sedex") return stored;
      const bases = OFFER_BASES[r.offer_type ?? ""] ?? null;
      if (!bases || typeof r.amount_cents !== "number") return "unknown";
      const extra =
        (r.upsell_bottle ? 1499 : 0) +
        (r.upsell_clarinha ? 1999 : 0) +
        umbrellaBumpPriceCents(r) +
        (r.upsell_spray ? 1999 : 0);
      for (const base of bases) {
        const diff = r.amount_cents - base - extra;
        if (diff === 1290) return "sedex";
        if (diff === 399) return "pac";
        if (diff === 0) return "free";
      }
      return "unknown";
    };
    const shipBucket = () => ({ orders: 0, paid: 0, revenue: 0 });
    const shipAgg: Record<string, { orders: number; paid: number; revenue: number }> = {
      free: shipBucket(), pac: shipBucket(), sedex: shipBucket(), unknown: shipBucket(),
    };
    for (const r of cur) {
      const kind = shippingKind(r as never);
      const b = shipAgg[kind] ?? shipAgg.unknown;
      b.orders += 1;
      if (r.status === "paid") { b.paid += 1; b.revenue += r.amount_cents || 0; }
    }
    const shipTotal = cur.length;
    const shipPaidTotal = shipAgg.free.paid + shipAgg.pac.paid + shipAgg.sedex.paid + shipAgg.unknown.paid;
    const shipping = {
      ...shipAgg,
      totalOrders: shipTotal,
      totalPaid: shipPaidTotal,
      sedexRate: shipTotal > 0 ? shipAgg.sedex.orders / shipTotal : 0,
      sedexPaidRate: shipPaidTotal > 0 ? shipAgg.sedex.paid / shipPaidTotal : 0,
      sedexRevenueExtra: shipAgg.sedex.paid * 1290,
    };

    // ===== Impacto do novo combo de 6 frascos (R$ 89,99) em ticket e LUCRO =====
    // Lucro líquido = bruto - 5% - R$ 1,69 (taxa do gateway), igual ao valor enviado ao Meta.
    const netCents = (grossCents: number) =>
      Math.max(0, Math.round((grossCents || 0) * 0.95 - 169));
    const aggProfit = (arr: typeof cur) => {
      const paid = arr.filter((r) => r.status === "paid");
      const revenue = paid.reduce((s2, r) => s2 + (r.amount_cents || 0), 0);
      const profit = paid.reduce((s2, r) => s2 + netCents(r.amount_cents || 0), 0);
      return {
        orders: arr.length,
        paid: paid.length,
        revenue,
        profit,
        ticket: paid.length > 0 ? revenue / paid.length : 0,
        profitPerOrder: paid.length > 0 ? profit / paid.length : 0,
        conv: arr.length > 0 ? paid.length / arr.length : 0,
      };
    };

    const megaRows = cur.filter((r) => r.offer_type === "mega");
    const nonMegaRows = cur.filter((r) => r.offer_type !== "mega");
    const megaAgg = aggProfit(megaRows);
    const otherAgg = aggProfit(nonMegaRows);
    const allAgg = aggProfit(cur);

    // Data de lançamento = primeiro pedido "mega" registrado no banco.
    const { data: firstMega } = await admin
      .from("orders").select("created_at").eq("offer_type", "mega")
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    const launchedAt: string | null = firstMega?.created_at ?? null;

    // Antes vs. depois: janelas simétricas em torno do lançamento (máx. 14 dias cada).
    let beforeAgg = aggProfit([]);
    let afterAgg = aggProfit([]);
    let windowDays = 0;
    if (launchedAt) {
      const launchMs = new Date(launchedAt).getTime();
      const elapsedDays = Math.max(1, Math.min(14, Math.floor((Date.now() - launchMs) / 86_400_000) || 1));
      windowDays = elapsedDays;
      const winMs = elapsedDays * 86_400_000;
      const { data: aroundRows } = await admin
        .from("orders").select("status, amount_cents, offer_type, created_at")
        .gte("created_at", new Date(launchMs - winMs).toISOString())
        .lte("created_at", new Date(launchMs + winMs).toISOString())
        .limit(50000);
      const around = (aroundRows ?? []) as Row[];
      beforeAgg = aggProfit(around.filter((r) => new Date(r.created_at).getTime() < launchMs) as typeof cur);
      afterAgg = aggProfit(around.filter((r) => new Date(r.created_at).getTime() >= launchMs) as typeof cur);
    }

    const liftPct = (a: number, b: number) => (b > 0 ? (a - b) / b : a > 0 ? 1 : 0);
    const mega = {
      launchedAt,
      windowDays,
      orders: megaAgg.orders,
      paid: megaAgg.paid,
      revenue: megaAgg.revenue,
      profit: megaAgg.profit,
      ticket: megaAgg.ticket,
      conv: megaAgg.conv,
      shareOrders: allAgg.orders > 0 ? megaAgg.orders / allAgg.orders : 0,
      shareRevenue: allAgg.revenue > 0 ? megaAgg.revenue / allAgg.revenue : 0,
      shareProfit: allAgg.profit > 0 ? megaAgg.profit / allAgg.profit : 0,
      ticketOthers: otherAgg.ticket,
      convOthers: otherAgg.conv,
      profitPerOrder: megaAgg.profitPerOrder,
      profitPerOrderOthers: otherAgg.profitPerOrder,
      ticketLift: liftPct(megaAgg.ticket, otherAgg.ticket),
      profitLift: liftPct(megaAgg.profitPerOrder, otherAgg.profitPerOrder),
      totalProfit: allAgg.profit,
      totalTicket: allAgg.ticket,
      totalProfitPerOrder: allAgg.profitPerOrder,
      before: beforeAgg,
      after: afterAgg,
      beforeAfter: {
        ticketLift: liftPct(afterAgg.ticket, beforeAgg.ticket),
        profitPerOrderLift: liftPct(afterAgg.profitPerOrder, beforeAgg.profitPerOrder),
        profitLift: liftPct(afterAgg.profit, beforeAgg.profit),
        convLift: liftPct(afterAgg.conv, beforeAgg.conv),
      },
    };

    return new Response(JSON.stringify({
      printedKits: printedKitMetrics(cur), kpis, upsell, kitBump, kitFlash, sprayOffer, postsell, shipping, mega, timeseries, useHourly, byState, byCity, byOffer, byDevice, byOs, hourDow,
      utmRanking, funnel, recentOrders, utmSources: utmSources.sort(), states: states.sort(),
      totalRowsScanned: rows?.length || 0,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("admin-metrics error", e);
    const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
    return new Response(JSON.stringify({ error: msg }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
