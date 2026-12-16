// Edge function: fruitfy-test
// Validates Fruitfy credentials by calling GET /api/me with the configured
// Bearer token + Store-Id. Admin-only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FRUITFY_BASE = "https://api.fruitfy.io";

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
    .in("key", ["FRUITFY_API_TOKEN", "FRUITFY_STORE_ID", "FRUITFY_PRODUCT_ID"]);
  const map: Record<string, string> = {};
  for (const r of (rows ?? []) as Array<{ key: string; value: string }>) map[r.key] = r.value;

  const apiToken = map.FRUITFY_API_TOKEN || Deno.env.get("FRUITFY_API_TOKEN") || "";
  const storeId = map.FRUITFY_STORE_ID || Deno.env.get("FRUITFY_STORE_ID") || "";
  const productId = map.FRUITFY_PRODUCT_ID || Deno.env.get("FRUITFY_PRODUCT_ID") || "";

  if (!apiToken || !storeId || !productId) {
    return json({
      ok: false,
      stage: "missing_credentials",
      message: "Preencha FRUITFY_API_TOKEN, FRUITFY_STORE_ID e FRUITFY_PRODUCT_ID antes de testar.",
    });
  }

  try {
    const res = await fetch(`${FRUITFY_BASE}/api/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Store-Id": storeId,
        Accept: "application/json",
      },
    });
    const text = await res.text();
    let body: any = null;
    try { body = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      return json({
        ok: false,
        stage: "auth_failed",
        status: res.status,
        message: body?.message || text.slice(0, 300),
      });
    }
    return json({
      ok: true,
      stage: "auth_ok",
      message: "Conexão com Fruitfy estabelecida com sucesso.",
    });
  } catch (e) {
    return json({
      ok: false,
      stage: "network_error",
      message: e instanceof Error ? e.message : String(e),
    });
  }
});
