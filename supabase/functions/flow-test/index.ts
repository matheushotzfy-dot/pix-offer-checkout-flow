// Edge function: flow-test — admin-only; confere as chaves da Flow via GET /v1/balance (não cria cobrança).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { FLOW_BASE, flowHeaders, loadFlowKeys } from "../_shared/flow.ts";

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

  const keys = await loadFlowKeys(supabase);
  if (!keys) return json({ ok: false, stage: "missing_credentials", message: "Chave pública ou secreta da Flow não configurada." });
  try {
    const res = await fetch(`${FLOW_BASE}/v1/balance`, { headers: flowHeaders(keys) });
    const text = await res.text();
    let code = ""; try { code = String(JSON.parse(text)?.errorCode || ""); } catch { /* ignore */ }
    if (res.status === 401 || res.status === 403) return json({ ok: false, stage: "auth_failed", status: res.status, message: code || "Chaves recusadas pela Flow." });
    if (!res.ok) return json({ ok: false, stage: "provider_error", status: res.status, message: code || `Flow respondeu ${res.status}` });
    return json({ ok: true, stage: "ok", message: "Chaves da Flow aceitas." });
  } catch (e) {
    return json({ ok: false, stage: "network", message: String(e) });
  }
});
