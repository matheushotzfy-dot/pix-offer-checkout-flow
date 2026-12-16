// Endpoint público de telemetria anti-clone (fire-and-forget).
//
// Recebe beacons de três eventos:
//   redirected -> desktop desviado para o domínio isca (script do <head>)
//   stayed     -> visitante permaneceu no site real
//   decoy_hit  -> carregamento registrado no próprio domínio isca
//
// Responde SEMPRE 200: um erro aqui jamais pode atrapalhar a navegação nem
// revelar ao clonador que existe monitoramento.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ok = () =>
  new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const EVENTS = new Set(["redirected", "stayed", "decoy_hit"]);
const DEVICES = new Set(["desktop", "mobile", "tablet", "bot", "unknown"]);

const clip = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};

function clientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || null;
  return req.headers.get("x-real-ip");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Rotina da loja antiga: desligada na plataforma de rastreio. Estava aberta a qualquer chamada
  // e não pode reenviar dados de clientes dos vendedores a serviços de anúncios.
  if (!Deno.env.get("STORE_CHECKOUT_OPEN")) {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return ok();

    const sessionId = clip(body.session_id, 80);
    const event = clip(body.event, 20);
    if (!sessionId || sessionId.length < 4 || !event || !EVENTS.has(event)) return ok();

    const deviceRaw = clip(body.device, 20) ?? "unknown";
    const device = DEVICES.has(deviceRaw) ? deviceRaw : "unknown";

    const screenRaw = Number(body.screen_w);
    const screenW = Number.isFinite(screenRaw) && screenRaw > 0 && screenRaw < 20000
      ? Math.round(screenRaw)
      : null;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { error } = await admin.from("decoy_visits").insert({
      session_id: sessionId,
      event,
      device,
      host: clip(body.host, 200),
      path: clip(body.path, 300),
      referrer: clip(body.referrer, 500),
      user_agent: clip(req.headers.get("user-agent"), 500),
      client_ip: clientIp(req),
      screen_w: screenW,
      utm_source: clip(body.utm_source, 120),
    });
    if (error) console.error("track-decoy insert error", error.message);
  } catch (e) {
    console.error("track-decoy error", e instanceof Error ? e.message : String(e));
  }

  return ok();
});
