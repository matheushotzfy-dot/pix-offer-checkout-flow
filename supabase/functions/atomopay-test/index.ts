// Edge function: atomopay-test — admin-only; validates the ÁtomoPay key via GET /withdrawals/balance.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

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

  const { data: row } = await supabase.from("configurations").select("value").eq("key", "ATOMOPAY_API_KEY").maybeSingle();
  const apiKey = (row as { value?: string } | null)?.value || Deno.env.get("ATOMOPAY_API_KEY") || Deno.env.get("STRIPE_LIVE_API_KEY") || "";
  if (!apiKey) return json({ ok: false, stage: "missing_credentials", message: "Chave da ÁtomoPay não configurada." });
  const hasSecret = !!(Deno.env.get("ATOMOPAY_WEBHOOK_SECRET") || Deno.env.get("STRIPE_WEBHOOK_SECRET"));
  try {
    const res = await fetch("https://appv2.atomopay.com.br/api/withdrawals/balance", { headers: { "x-api-key": apiKey, Accept: "application/json" } });
    const text = await res.text();
    if (!res.ok) return json({ ok: false, stage: "auth_failed", status: res.status, message: text.slice(0, 300) });
    if (!hasSecret) return json({ ok: false, stage: "missing_webhook_secret", message: "Chave OK, mas falta o segredo do webhook." });
    return json({ ok: true, stage: "ok", message: "Chave da ÁtomoPay válida e segredo do webhook configurado." });
  } catch (e) {
    return json({ ok: false, stage: "network", message: String(e) });
  }
});
