// Edge function: get-meta-pixel
// Returns the public Meta Pixel ID so the frontend can initialize the pixel.
// Pixel IDs are NOT secret — they are visible in the page source on every site that uses Meta Pixel.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

// Cache em memória do isolate: evita bater no banco a cada request.
let cachedId: string | null = null;

async function readPixelId(): Promise<string> {
  if (cachedId !== null) return cachedId;
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const { data } = await supabase
      .from("configurations")
      .select("value")
      .eq("key", "META_PIXEL_ID")
      .abortSignal(ctrl.signal)
      .maybeSingle();
    cachedId = (data?.value || Deno.env.get("META_PIXEL_ID") || "").trim();
  } catch (_e) {
    // Nunca deixa a request pendurada: responde com o fallback do ambiente.
    return (Deno.env.get("META_PIXEL_ID") || "").trim();
  } finally {
    clearTimeout(timer);
  }
  return cachedId;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let id = "";
  try {
    id = await readPixelId();
  } catch (_e) {
    id = "";
  }

  return new Response(JSON.stringify({ pixel_id: id }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
