import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "./cron-auth.ts";

/** Internal callbacks and schedules may send; manual overrides require admin/auth. */
export async function authorizeEmailRequest(request: Request): Promise<boolean> {
  if (authenticateCronRequest(request) === null) return true;
  const token = /^Bearer\s+([^\s,]+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return false;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const appKey = Deno.env.get("LOVABLE_API_KEY");
  if ((service && token === service) || (appKey && token === appKey)) return true;
  const url = Deno.env.get("SUPABASE_URL");
  if (!url || !service) return false;
  const db = createClient(url, service);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return false;
  const role = await db.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  return !role.error && role.data === true;
}