// Funil avançado do site: monta a escada completa (visita -> combo -> dados ->
// PIX -> pago), a perda em cada degrau, os recortes por aparelho/origem/combo e
// a comparação direta entre dois períodos — que é o que permite dizer se uma
// mudança (preço, oferta, layout) ajudou ou atrapalhou as vendas.
//
// Auth: Bearer JWT + papel admin (mesma política das demais funções do painel).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface Body {
  /** Janela principal (período "depois"). */
  from?: string;
  to?: string;
  /** Janela de comparação. Se ausente, usamos o período imediatamente anterior. */
  compareFrom?: string | null;
  compareTo?: string | null;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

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
      const { data: claims } = await authed.auth.getClaims(token);
      if (claims?.claims?.sub) {
        userId = claims.claims.sub as string;
      }
    } catch (_) { /* fallback remoto abaixo */ }
    if (!userId) {
      const { data: u } = await admin.auth.getUser(token);
      userId = u?.user?.id ?? null;
    }
    if (!userId) return json({ error: "Unauthorized" }, 401);

    const { data: roleRow } = await admin
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!roleRow) return json({ error: "Forbidden" }, 403);

    const body: Body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const to = body.to || new Date().toISOString();
    const from = body.from || new Date(Date.now() - 7 * 24 * 3600_000).toISOString();

    const span = new Date(to).getTime() - new Date(from).getTime();
    const compareTo = body.compareTo || from;
    const compareFrom = body.compareFrom || new Date(new Date(compareTo).getTime() - span).toISOString();

    const [cur, prev, marks] = await Promise.all([
      admin.rpc("admin_funnel_report", { p_from: from, p_to: to }),
      admin.rpc("admin_funnel_report", { p_from: compareFrom, p_to: compareTo }),
      admin.from("price_experiments")
        .select("id, changed_at, label, notes")
        .gte("changed_at", compareFrom)
        .order("changed_at", { ascending: false })
        .limit(50),
    ]);

    if (cur.error) throw cur.error;
    if (prev.error) throw prev.error;

    return json({
      window: { from, to },
      compareWindow: { from: compareFrom, to: compareTo },
      current: cur.data,
      previous: prev.data,
      markers: marks.data ?? [],
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro inesperado";
    console.error("admin-funnel", message);
    return json({ error: message }, 500);
  }
});
