// Edge function: hotzfy-test
// Validates Hotzfy credentials by pinging the API.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const HOTZFY_BASE = "https://glccldyjevnmoogakqxw.supabase.co/functions/v1/pix-api";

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

  const { data: rows } = await supabase
    .from("configurations")
    .select("key,value")
    .in("key", ["HOTZFY_API_KEY"]);
  const map: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) map[r.key] = r.value;
  const apiKey = map.HOTZFY_API_KEY || Deno.env.get("HOTZFY_API_KEY") || "";

  if (!apiKey) {
    return json({
      ok: false,
      stage: "missing_credentials",
      message: "Preencha HOTZFY_API_KEY no painel antes de testar.",
    });
  }

  try {
    const res = await fetch(`${HOTZFY_BASE}/v1/ping`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    });
    const text = await res.text();
    let body: any = null;
    try { body = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok || !body?.ok) {
      return json({
        ok: false,
        stage: "ping_failed",
        status: res.status,
        message: body?.error?.message || text.slice(0, 300),
      });
    }
    return json({
      ok: true,
      stage: "ping_ok",
      message: `Conexão com Hotzfy estabelecida (api ${body.api_version || "v1"}).`,
    });
  } catch (e) {
    return json({
      ok: false,
      stage: "network_error",
      message: e instanceof Error ? e.message : String(e),
    });
  }
});
