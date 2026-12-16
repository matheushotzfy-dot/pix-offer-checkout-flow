// Conversão de PIX por gateway (Fruitfy, VeoPag, ...).
// A agregação acontece no banco (RPC admin_gateway_stats) para nunca dar
// statement timeout à medida que a tabela orders cresce.
// Auth: Bearer JWT + papel admin em user_roles (mesmo padrão de admin-metrics).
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

interface Body {
  from?: string;
  to?: string;
}

interface StatRow {
  gateway: string;
  pix_generated: number | string;
  paid: number | string;
  revenue_cents: number | string;
  pending: number | string;
  failed: number | string;
  first_order_at: string | null;
  last_order_at: string | null;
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

    // Validação local do JWT com fallback remoto (tolera clock skew).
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

    const body: Body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const to = isIso(body.to) ? new Date(body.to) : new Date();
    const from = isIso(body.from)
      ? new Date(body.from)
      : new Date(to.getTime() - 30 * 24 * 3600_000);
    if (from.getTime() > to.getTime()) {
      return json({ error: "Período inválido: início depois do fim." }, 400);
    }

    // Período anterior de igual duração, para o delta de conversão.
    const spanMs = Math.max(1, to.getTime() - from.getTime());
    const prevFrom = new Date(from.getTime() - spanMs);
    const prevTo = new Date(from.getTime() - 1);

    const [curRes, prevRes, cfgRes] = await Promise.all([
      admin.rpc("admin_gateway_stats", { p_from: from.toISOString(), p_to: to.toISOString() }),
      admin.rpc("admin_gateway_stats", { p_from: prevFrom.toISOString(), p_to: prevTo.toISOString() }),
      admin.from("configurations").select("value").eq("key", "PAYMENT_GATEWAY").maybeSingle(),
    ]);

    if (curRes.error) throw curRes.error;

    const shape = (rows: StatRow[] | null) =>
      (rows ?? []).map((r) => {
        const pix = num(r.pix_generated);
        const paid = num(r.paid);
        const revenue = num(r.revenue_cents);
        return {
          gateway: r.gateway,
          pixGenerated: pix,
          paid,
          pending: num(r.pending),
          failed: num(r.failed),
          revenueCents: revenue,
          conv: pix > 0 ? paid / pix : 0,
          ticketCents: paid > 0 ? revenue / paid : 0,
          revenuePerPixCents: pix > 0 ? revenue / pix : 0,
          firstOrderAt: r.first_order_at,
          lastOrderAt: r.last_order_at,
        };
      });

    const current = shape(curRes.data as StatRow[] | null);
    const previous = shape((prevRes.error ? [] : prevRes.data) as StatRow[] | null);
    const prevByGateway = new Map(previous.map((g) => [g.gateway, g]));

    const gateways = current
      .map((g) => {
        const p = prevByGateway.get(g.gateway);
        return {
          ...g,
          prevConv: p?.conv ?? 0,
          convDelta: p && p.conv > 0 ? g.conv - p.conv : 0,
          prevRevenueCents: p?.revenueCents ?? 0,
          revenueDelta:
            p && p.revenueCents > 0 ? (g.revenueCents - p.revenueCents) / p.revenueCents : 0,
        };
      })
      .sort((a, b) => b.pixGenerated - a.pixGenerated);

    const totals = gateways.reduce(
      (acc, g) => {
        acc.pixGenerated += g.pixGenerated;
        acc.paid += g.paid;
        acc.revenueCents += g.revenueCents;
        return acc;
      },
      { pixGenerated: 0, paid: 0, revenueCents: 0 },
    );

    return json({
      from: from.toISOString(),
      to: to.toISOString(),
      activeGateway: (cfgRes.data?.value ?? "fruitfy").toLowerCase(),
      gateways,
      totals: {
        ...totals,
        conv: totals.pixGenerated > 0 ? totals.paid / totals.pixGenerated : 0,
        ticketCents: totals.paid > 0 ? totals.revenueCents / totals.paid : 0,
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : JSON.stringify(e);
    console.error("admin-gateway-stats error", message);
    return json({ error: message }, 500);
  }
});
