// Impacto do reajuste de preços: compara o desempenho ANTES e DEPOIS do momento
// da troca, com janelas de mesma duração (comparação justa), e devolve também o
// snapshot congelado do dia da mudança.
//
// Auth: Bearer JWT + papel admin em user_roles (mesmo padrão de admin-decoy-stats).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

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

type Admin = ReturnType<typeof createClient>;

export interface WindowStats {
  from: string;
  to: string;
  hours: number;
  trafficSessions: number;
  checkoutSessions: number;
  pixGenerated: number;
  paid: number;
  revenueCents: number;
  /** checkout_sessions -> pix gerado */
  leadRate: number;
  /** pix gerado -> pago */
  conv: number;
  /** visitantes do site -> compra paga (conversão real do site) */
  siteConv: number;
  /** visitantes do site -> chegaram no checkout */
  siteToCheckout: number;
  /** visitantes do site -> geraram PIX */
  siteToPix: number;
  ticketCents: number;
  revenuePerSessionCents: number;
  /** receita / visitante do site */
  revenuePerVisitorCents: number;
  /** recorte só da oferta de 1 frasco (a que teve o preço alterado) */
  single: { pix: number; paid: number; revenueCents: number; conv: number; siteConv: number; shareOfPaid: number };
  byOffer: Array<{ offer: string; orders: number; paid: number; revenueCents: number }>;
}


const distinct = (rows: Array<{ session_id: string | null }> | null) =>
  new Set((rows ?? []).map((r) => r.session_id).filter(Boolean) as string[]).size;

async function statsFor(admin: Admin, from: Date, to: Date): Promise<WindowStats> {
  const fromIso = from.toISOString();
  const toIso = to.toISOString();

  const [decoy, upsell, orders] = await Promise.all([
    admin.from("decoy_visits").select("session_id").gte("created_at", fromIso).lt("created_at", toIso),
    admin.from("upsell_events").select("session_id").gte("created_at", fromIso).lt("created_at", toIso),
    admin
      .from("orders")
      .select("offer_type,status,amount_cents,postsell_kit")
      .gte("created_at", fromIso)
      .lt("created_at", toIso),
  ]);

  const rows = (orders.data ?? []) as Array<{
    offer_type: string | null;
    status: string | null;
    amount_cents: number | null;
    postsell_kit: boolean | null;
  }>;
  const main = rows.filter((r) => r.postsell_kit !== true);
  const paidRows = main.filter((r) => r.status === "paid");

  const revenueCents = rows
    .filter((r) => r.status === "paid")
    .reduce((s, r) => s + (r.amount_cents ?? 0), 0);

  const byOfferMap = new Map<string, { orders: number; paid: number; revenueCents: number }>();
  for (const r of rows) {
    const key = r.postsell_kit === true ? "kit" : (r.offer_type ?? "—");
    const b = byOfferMap.get(key) ?? { orders: 0, paid: 0, revenueCents: 0 };
    b.orders += 1;
    if (r.status === "paid") {
      b.paid += 1;
      b.revenueCents += r.amount_cents ?? 0;
    }
    byOfferMap.set(key, b);
  }

  const checkoutSessions = distinct(upsell.data as never);
  const trafficSessions = distinct(decoy.data as never);
  const pixGenerated = main.length;
  const paid = paidRows.length;

  // Recorte da oferta de 1 frasco — a que sofreu o reajuste.
  const singlePix = main.filter((r) => r.offer_type === "single");
  const singlePaid = singlePix.filter((r) => r.status === "paid");
  const singleRevenue = singlePaid.reduce((s, r) => s + (r.amount_cents ?? 0), 0);

  return {
    from: fromIso,
    to: toIso,
    hours: Math.max(0, (to.getTime() - from.getTime()) / 3_600_000),
    trafficSessions,
    checkoutSessions,
    pixGenerated,
    paid,
    revenueCents,
    leadRate: checkoutSessions > 0 ? pixGenerated / checkoutSessions : 0,
    conv: pixGenerated > 0 ? paid / pixGenerated : 0,
    siteConv: trafficSessions > 0 ? paid / trafficSessions : 0,
    siteToCheckout: trafficSessions > 0 ? checkoutSessions / trafficSessions : 0,
    siteToPix: trafficSessions > 0 ? pixGenerated / trafficSessions : 0,
    ticketCents: paid > 0 ? Math.round(revenueCents / paid) : 0,
    revenuePerSessionCents:
      checkoutSessions > 0 ? Math.round(revenueCents / checkoutSessions) : 0,
    revenuePerVisitorCents:
      trafficSessions > 0 ? Math.round(revenueCents / trafficSessions) : 0,
    single: {
      pix: singlePix.length,
      paid: singlePaid.length,
      revenueCents: singleRevenue,
      conv: singlePix.length > 0 ? singlePaid.length / singlePix.length : 0,
      siteConv: trafficSessions > 0 ? singlePaid.length / trafficSessions : 0,
      shareOfPaid: paid > 0 ? singlePaid.length / paid : 0,
    },
    byOffer: [...byOfferMap.entries()]
      .map(([offer, v]) => ({ offer, ...v }))
      .sort((a, b) => b.revenueCents - a.revenueCents),
  };

}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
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
    if (!userId) return json({ error: "Unauthorized" }, 401);

    const { data: roleRow } = await admin
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!roleRow) return json({ error: "Forbidden" }, 403);

    const body = req.method === "POST"
      ? (await req.json().catch(() => ({}))) as { mode?: string }
      : {};

    const { data: exp } = await admin
      .from("price_experiments")
      .select("*")
      .order("changed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!exp) return json({ error: "Nenhum experimento de preço registrado." }, 404);

    const changedAt = new Date(exp.changed_at as string);
    const now = new Date();

    // "Depois" = da troca até agora. "Antes" = mesma duração, imediatamente anterior.
    // Mínimo de 1h para evitar janelas degeneradas logo após a troca.
    const elapsedMs = Math.max(3_600_000, now.getTime() - changedAt.getTime());
    const mode = body.mode === "24h" ? 24 * 3_600_000 : body.mode === "7d" ? 7 * 86_400_000 : elapsedMs;
    const windowMs = Math.min(mode, Math.max(elapsedMs, 3_600_000));

    const after = await statsFor(admin, changedAt, now);
    const before = await statsFor(admin, new Date(changedAt.getTime() - windowMs), changedAt);

    const lift = (a: number, b: number) => (b > 0 ? a / b - 1 : a > 0 ? 1 : 0);

    return json({
      experiment: {
        id: exp.id,
        label: exp.label,
        changedAt: exp.changed_at,
        oldPrices: exp.old_prices,
        newPrices: exp.new_prices,
        baseline: exp.baseline,
        notes: exp.notes,
      },
      before,
      after,
      deltas: {
        conv: lift(after.conv, before.conv),
        leadRate: lift(after.leadRate, before.leadRate),
        ticket: lift(after.ticketCents, before.ticketCents),
        revenuePerSession: lift(after.revenuePerSessionCents, before.revenuePerSessionCents),
        paid: lift(after.paid, before.paid),
        revenue: lift(after.revenueCents, before.revenueCents),
        pixGenerated: lift(after.pixGenerated, before.pixGenerated),
        checkoutSessions: lift(after.checkoutSessions, before.checkoutSessions),
        trafficSessions: lift(after.trafficSessions, before.trafficSessions),
        siteConv: lift(after.siteConv, before.siteConv),
        siteToCheckout: lift(after.siteToCheckout, before.siteToCheckout),
        siteToPix: lift(after.siteToPix, before.siteToPix),
        revenuePerVisitor: lift(after.revenuePerVisitorCents, before.revenuePerVisitorCents),
        singlePaid: lift(after.single.paid, before.single.paid),
        singleConv: lift(after.single.conv, before.single.conv),
        singleSiteConv: lift(after.single.siteConv, before.single.siteConv),
        singleShare: lift(after.single.shareOfPaid, before.single.shareOfPaid),
      },

    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erro inesperado" }, 500);
  }
});
