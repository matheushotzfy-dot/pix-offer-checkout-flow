import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const input = z.object({ order_id: z.string().uuid() }).strict().safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: "Pedido inválido" }, 400);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Serviço indisponível" }, 503);
  try {
    const db = createClient(url, key);
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Entre no painel para continuar" }, 401);
    const { data: admin, error: roleError } = await db.rpc("has_role", { _user_id: auth.user.id, _role: "admin" });
    if (roleError || admin !== true) return json({ error: "Acesso restrito ao administrador" }, 403);
    const { data, error } = await db.rpc("mark_order_delivered", { p_order_id: input.data.order_id, p_admin_id: auth.user.id });
    if (error) return json({ error: "Não é possível marcar: pedido não pago ou reembolso já emitido." }, 409);
    return json({ delivered_at: data });
  } catch { return json({ error: "Não foi possível registrar a entrega" }, 500); }
});
