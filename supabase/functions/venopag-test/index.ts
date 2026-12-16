// Edge function: venopag-test
// Tests VenoPag credentials by attempting a lightweight authenticated call.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VENOPAG_BASE = "https://venopagments.com";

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
    .in("key", ["VENOPAG_CLIENT_ID", "VENOPAG_CLIENT_SECRET"]);
  const map: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) map[r.key] = r.value;

  const client_id = map.VENOPAG_CLIENT_ID || Deno.env.get("VENOPAG_CLIENT_ID") || "";
  const client_secret = map.VENOPAG_CLIENT_SECRET || Deno.env.get("VENOPAG_CLIENT_SECRET") || "";

  if (!client_id || !client_secret) {
    return json({
      ok: false,
      stage: "missing_credentials",
      message: "Preencha VENOPAG_CLIENT_ID e VENOPAG_CLIENT_SECRET no painel antes de testar.",
    });
  }

  try {
    // Ping consult-transaction with a bogus request_number: valid creds return 404 (not found),
    // invalid creds return 401. Either way we can detect authentication status.
    const res = await fetch(`${VENOPAG_BASE}/api/consult-transaction?request_number=veo_test_ping`, {
      method: "GET",
      headers: {
        "X-Client-Id": client_id,
        "X-Client-Secret": client_secret,
        Accept: "application/json",
      },
    });
    const text = await res.text();
    let body: any = null;
    try { body = JSON.parse(text); } catch { /* ignore */ }

    if (res.status === 401 || res.status === 403) {
      return json({
        ok: false,
        stage: "auth_failed",
        status: res.status,
        message: body?.error || "Credenciais inválidas ou sem permissão.",
      });
    }
    // 200 (unlikely), 400, 404 all imply authentication was accepted
    return json({
      ok: true,
      stage: "auth_ok",
      status: res.status,
      message: "Conexão com VenoPag estabelecida com sucesso.",
    });
  } catch (e) {
    return json({
      ok: false,
      stage: "network_error",
      message: e instanceof Error ? e.message : String(e),
    });
  }
});
