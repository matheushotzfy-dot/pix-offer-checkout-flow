import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { authorizeEmailRequest } from "../_shared/email-auth.ts";
import { dispatchPixEmail } from "../_shared/pix-email.ts";
import { PIX_REMINDER_DELAY_MS } from "../_shared/pix-email-rules.ts";
import { legacyStoreClosed } from "../_shared/legacy-store.ts";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Tracking-only platform: no PIX notice or reminder is ever sent (owner's rule).
  const closed = legacyStoreClosed();
  if (closed) return closed;
  if (!await authorizeEmailRequest(req)) return json({ error: "Unauthorized" }, 401);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let body: { order_id?: string; stage?: "generated" | "recovery"; dry_run?: boolean } = {};
    if (req.method === "POST") { try { body = await req.json(); } catch { /* Schedule body may be empty. */ } }
    if (body.order_id) return json(await dispatchPixEmail(db, body.order_id, body.stage ?? "recovery", Boolean(body.dry_run)));
    const now = Date.now();
    const oldest = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const due = new Date(now - PIX_REMINDER_DELAY_MS).toISOString();
    // Retry generated notices separately. Old purchases are never announced as newly generated.
    const generated = await db.from("orders").select("id").in("status", ["waiting_payment", "pending"])
      .eq("is_test", false).not("pix_code", "is", null).neq("pix_code", "")
      .is("pix_generated_email_sent_at", null).gt("pix_generated_at", oldest).order("pix_generated_at").limit(100);
    if (generated.error) throw new Error(generated.error.message);
    const recovery = await db.from("orders").select("id").in("status", ["waiting_payment", "pending"])
      .eq("is_test", false).not("pix_code", "is", null).neq("pix_code", "")
      .is("pix_recovery_email_sent_at", null).is("parent_order_id", null)
      .or(`and(pix_generated_at.lte.${due},pix_generated_at.gt.${oldest}),and(pix_generated_at.is.null,created_at.lte.${due},created_at.gt.${oldest})`)
      .order("created_at").limit(100);
    if (recovery.error) throw new Error(recovery.error.message);
    let sent = 0, failed = 0;
    for (const stage of ["generated", "recovery"] as const) {
      for (const order of (stage === "generated" ? generated.data : recovery.data) ?? []) {
        const result = await dispatchPixEmail(db, order.id, stage, Boolean(body.dry_run));
        if (!result.ok) failed++; else if (!("skipped" in result) && !body.dry_run) sent++;
      }
    }
    return json({ ok: failed === 0, dry_run: Boolean(body.dry_run), generated_candidates: generated.data?.length ?? 0, recovery_candidates: recovery.data?.length ?? 0, sent, failed });
  } catch (error) { return json({ ok: false, details: error instanceof Error ? error.message : "PIX email failed" }, 500); }
});
