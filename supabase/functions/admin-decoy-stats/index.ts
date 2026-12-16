// Métricas do sistema anti-clone para o painel admin.
// Auth: Bearer JWT + papel admin em user_roles (mesmo padrão de admin-gateway-stats).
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

interface StatRow {
  event: string;
  device: string;
  visits: number | string;
  sessions: number | string;
  converted_sessions: number | string;
  revenue_cents: number | string;
}

interface SeriesRow {
  day: string;
  redirected: number | string;
  stayed: number | string;
  decoy_hit: number | string;
}

const num = (v: number | string | null | undefined) => Number(v ?? 0) || 0;
const isIso = (v: unknown): v is string =>
  typeof v === "string" && !Number.isNaN(new Date(v).getTime());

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
      ? await req.json().catch(() => ({})) as { from?: string; to?: string }
      : {};
    const to = isIso(body.to) ? new Date(body.to) : new Date();
    const from = isIso(body.from)
      ? new Date(body.from)
      : new Date(to.getTime() - 30 * 24 * 3600_000);
    if (from.getTime() > to.getTime()) {
      return json({ error: "Período inválido: início depois do fim." }, 400);
    }

    const [statsRes, seriesRes] = await Promise.all([
      admin.rpc("admin_decoy_stats", { p_from: from.toISOString(), p_to: to.toISOString() }),
      admin.rpc("admin_decoy_timeseries", { p_from: from.toISOString(), p_to: to.toISOString() }),
    ]);
    if (statsRes.error) throw statsRes.error;

    const rows = (statsRes.data ?? []) as StatRow[];

    const agg = (event: string) =>
      rows.filter((r) => r.event === event).reduce(
        (acc, r) => {
          acc.visits += num(r.visits);
          acc.sessions += num(r.sessions);
          acc.convertedSessions += num(r.converted_sessions);
          acc.revenueCents += num(r.revenue_cents);
          return acc;
        },
        { visits: 0, sessions: 0, convertedSessions: 0, revenueCents: 0 },
      );

    const redirected = agg("redirected");
    const stayed = agg("stayed");
    const decoyHit = agg("decoy_hit");

    // Ticket médio por sessão de quem FICOU no site real. É a melhor proxy
    // disponível do valor de uma sessão desktop desviada.
    const valuePerStayedSession = stayed.sessions > 0 ? stayed.revenueCents / stayed.sessions : 0;
    const lostSessions = Math.max(0, redirected.sessions - redirected.convertedSessions);
    const estimatedLostCents = Math.round(lostSessions * valuePerStayedSession);

    const totalSessions = redirected.sessions + stayed.sessions;

    return json({
      from: from.toISOString(),
      to: to.toISOString(),
      redirected,
      stayed,
      decoyHit,
      byDevice: rows.map((r) => ({
        event: r.event,
        device: r.device,
        visits: num(r.visits),
        sessions: num(r.sessions),
        convertedSessions: num(r.converted_sessions),
        revenueCents: num(r.revenue_cents),
      })),
      totals: {
        sessions: totalSessions,
        redirectShare: totalSessions > 0 ? redirected.sessions / totalSessions : 0,
        lostSessions,
        valuePerStayedSessionCents: Math.round(valuePerStayedSession),
        estimatedLostCents,
      },
      series: ((seriesRes.error ? [] : seriesRes.data) as SeriesRow[] | null ?? []).map((r) => ({
        day: r.day,
        redirected: num(r.redirected),
        stayed: num(r.stayed),
        decoyHit: num(r.decoy_hit),
      })),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : JSON.stringify(e);
    console.error("admin-decoy-stats error", message);
    return json({ error: message }, 500);
  }
});
