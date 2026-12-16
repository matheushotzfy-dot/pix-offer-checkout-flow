// Ajuste manual de créditos pelo administrador (somar ou remover).
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  store_id: z.string().uuid(),
  amount: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= 1_000_000, "valor inválido"),
  note: z.string().max(200).optional(),
});

Deno.serve(async (req) => {
  // Créditos e painel do seller saíram do ar em 16/12/2026: a cobrança é por split fora daqui.
  if (Deno.env.get("SELLER_PANEL_OPEN") !== "true") {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { "Content-Type": "application/json" } });
  }
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(token);
    if (!u?.user) return json({ error: "unauthorized" }, 401);
    const { data: isAdmin } = await sb.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "forbidden" }, 403);

    const raw = await req.json().catch(() => null);
    // Ação somente-admin: e-mail do dono de uma loja, para a ficha da conta.
    const owner = z.object({ action: z.literal("owner_email"), store_id: z.string().uuid() }).safeParse(raw);
    if (owner.success) {
      const { data: store } = await sb.from("stores").select("user_id").eq("id", owner.data.store_id).maybeSingle();
      if (!store) return json({ error: "loja não encontrada" }, 404);
      const { data: au } = await sb.auth.admin.getUserById(store.user_id);
      return json({ email: au?.user?.email ?? null, last_sign_in_at: au?.user?.last_sign_in_at ?? null });
    }
    // Ação somente-admin: concluir manualmente uma venda (credita uma única vez, atômico).
    const confirm = z.object({ action: z.literal("confirm_purchase"), purchase_id: z.string().uuid() }).safeParse(raw);
    if (confirm.success) {
      const { data: p } = await sb.from("credit_purchases").select("id, status").eq("id", confirm.data.purchase_id).maybeSingle();
      if (!p) return json({ error: "venda não encontrada" }, 404);
      if (p.status === "paid") return json({ error: "venda já está paga" }, 409);
      const { data: credited, error: cErr } = await sb.rpc("credit_purchase_paid", { p_purchase_id: p.id });
      if (cErr) { console.error("confirm_purchase failed", cErr.message); return json({ error: "não foi possível confirmar" }, 500); }
      if (!credited) return json({ error: "venda já está paga" }, 409);
      console.log("manual purchase confirmation", { purchase_id: p.id, admin: u.user.id });
      return json({ ok: true });
    }
    const parsed = Body.safeParse(raw);
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { store_id, amount, note } = parsed.data;

    // Saldo e extrato mudam juntos, numa única transação travada no banco.
    const { data: balance, error } = await sb.rpc("admin_adjust_credits", {
      p_store_id: store_id, p_amount: amount, p_note: note ?? "",
    });
    if (error) {
      if (error.message.includes("insufficient")) return json({ error: "saldo insuficiente" }, 400);
      if (error.message.includes("store not found")) return json({ error: "loja não encontrada" }, 404);
      console.error("admin-credits failed", error.message);
      return json({ error: "não foi possível ajustar" }, 500);
    }
    return json({ ok: true, balance });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "erro" }, 500);
  }
});
