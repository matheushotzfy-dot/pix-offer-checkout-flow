// Edge function: mangofy-test — admin-only; checks Mangofy credentials via GET /payment/<inexistente>.
// 404 = autenticado (pagamento não existe); 401/403 = credenciais recusadas.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { MANGOFY_BASE, mangofyHeaders } from "../_shared/mangofy.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "unauthorized" }, 401);
  const { data: u, error } = await supabase.auth.getUser(token);
  if (error || !u.user) return json({ error: "unauthorized" }, 401);
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
  if (!isAdmin) return json({ error: "forbidden" }, 403);

  const { data: rows } = await supabase.from("configurations").select("key,value").in("key", ["MANGOFY_API_KEY", "MANGOFY_STORE_CODE"]);
  const cfg = Object.fromEntries((rows || []).map((r: { key: string; value: string }) => [r.key, r.value]));
  if (!cfg.MANGOFY_API_KEY || !cfg.MANGOFY_STORE_CODE) return json({ ok: false, stage: "missing_credentials", message: "API key ou Store Code da Mangofy não configurados." });
  try {
    const res = await fetch(`${MANGOFY_BASE}/payment/teste-conexao`, { headers: mangofyHeaders(cfg.MANGOFY_API_KEY, cfg.MANGOFY_STORE_CODE) });
    const text = await res.text();
    if (res.status === 401 || res.status === 403) return json({ ok: false, stage: "auth_failed", status: res.status, message: text.slice(0, 300) });
    if (res.status >= 500) return json({ ok: false, stage: "provider_error", status: res.status, message: text.slice(0, 300) });
    return json({ ok: true, stage: "ok", message: "Credenciais da Mangofy aceitas." });
  } catch (e) {
    return json({ ok: false, stage: "network", message: String(e) });
  }
});
