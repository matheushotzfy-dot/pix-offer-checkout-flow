// Edge function: bspay-test
// Tests BSPay credentials by attempting a login. Reads credentials from
// the `configurations` table first (preferred) and falls back to env vars.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VEOPAG_BASE = "https://api.veopag.com";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Verify caller is an authenticated admin
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "unauthorized" }, 401);

  const { data: userRes, error: uerr } = await supabase.auth.getUser(token);
  if (uerr || !userRes.user) return json({ error: "unauthorized" }, 401);
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userRes.user.id,
    _role: "admin",
  });
  if (!isAdmin) return json({ error: "forbidden" }, 403);

  // Load credentials from configurations
  const { data: rows } = await supabase
    .from("configurations")
    .select("key,value")
    .in("key", ["BSPAY_CLIENT_ID", "BSPAY_CLIENT_SECRET"]);
  const map: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) map[r.key] = r.value;

  const client_id = map.BSPAY_CLIENT_ID || Deno.env.get("BSPAY_CLIENT_ID") || "";
  const client_secret = map.BSPAY_CLIENT_SECRET || Deno.env.get("BSPAY_CLIENT_SECRET") || "";

  if (!client_id || !client_secret) {
    return json({
      ok: false,
      stage: "missing_credentials",
      message: "Preencha BSPAY_CLIENT_ID e BSPAY_CLIENT_SECRET no painel antes de testar.",
    }, 200);
  }

  try {
    const res = await fetch("https://api.bspay.co/v2/oauth/token", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${client_id}:${client_secret}`)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "client_credentials" }),
    });
    const text = await res.text();
    let body: any = null;
    try { body = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      return json({
        ok: false,
        stage: "login_failed",
        status: res.status,
        message: body?.message || text.slice(0, 300),
      }, 200);
    }
    return json({
      ok: true,
      stage: "login_ok",
      has_token: !!(body?.access_token ?? body?.data?.access_token),
      message: "Conexão com BSPay estabelecida com sucesso.",
    });
  } catch (e) {
    return json({
      ok: false,
      stage: "network_error",
      message: e instanceof Error ? e.message : String(e),
    }, 200);
  }
});
