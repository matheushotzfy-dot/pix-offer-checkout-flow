// Edge function: meta-capi
// Sends events to Meta Conversions API (server-side).
// Used for both client-triggered events (InitiateCheckout) and webhook-triggered (Purchase).
// Every attempt (success or failure) is recorded in public.capi_event_logs for auditing.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.0";
import { legacyStoreClosed } from "../_shared/legacy-store.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface CapiUserData {
  email?: string;
  phone?: string;
  cpf?: string;
  first_name?: string;
  last_name?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  fbp?: string;
  fbc?: string;
  client_ip?: string;
  user_agent?: string;
  /** Can be a single value or multiple (e.g. order_id + cpf hashed) */
  external_id?: string | string[];
  /** Date of birth in YYYYMMDD format (optional) */
  date_of_birth?: string;
  /** Gender: 'm' or 'f' (optional) */
  gender?: string;
}

interface CapiEventBody {
  event_name: string;
  event_id: string;
  event_time?: number;
  source_url?: string;
  action_source?: "website" | "system_generated";
  user_data: CapiUserData;
  custom_data?: {
    currency?: string;
    value?: number;
    contents?: Array<{ id: string; quantity: number; item_price?: number }>;
    content_ids?: string[];
    content_type?: "product" | "product_group";
    num_items?: number;
    [k: string]: unknown;
  };
  /** Optional: id of our internal order, used for log correlation */
  order_id?: string;
  /** Optional: where this call came from (e.g. "client", "webhook") */
  source?: string;
  /**
   * Pedido/navegação de teste (`?test=1`). Só é enviado ao Meta quando existe
   * um `META_TEST_EVENT_CODE` configurado; caso contrário é descartado para não
   * contaminar o aprendizado do pixel real.
   */
  test_event?: boolean;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toLowerCase());
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashIfPresent(v?: string): Promise<string | undefined> {
  if (!v) return undefined;
  const cleaned = v.trim();
  if (!cleaned) return undefined;
  return sha256Hex(cleaned);
}

/** Normalize Brazilian phone to E.164 digits (55 + DDD + number). */
function normalizeBrPhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  let d = raw.replace(/\D/g, "");
  if (!d) return undefined;
  // Strip leading zeros
  d = d.replace(/^0+/, "");
  // If already starts with 55 and length is plausible (12 or 13), keep it
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  // Otherwise, assume local BR number (10 or 11 digits) and prepend 55
  if (d.length === 10 || d.length === 11) return `55${d}`;
  // Fallback: return digits as-is (better than nothing for matching)
  return d;
}

/** Geo derivado do IP, em cache por 6h para não fazer 1 lookup por evento. */
interface GeoInfo {
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
}
const GEO_TTL_MS = 6 * 60 * 60 * 1000;
const geoCache = new Map<string, { at: number; geo: GeoInfo }>();

function geoFromHeaders(req: Request): GeoInfo {
  const h = (k: string) => req.headers.get(k)?.trim() || undefined;
  return {
    city: h("cf-ipcity") || h("x-vercel-ip-city"),
    state: h("cf-region-code") || h("x-vercel-ip-country-region"),
    zip: h("cf-postal-code"),
    country: (h("cf-ipcountry") || h("x-vercel-ip-country"))?.toLowerCase(),
  };
}

/** Nomes de região devolvidos por serviços de geo → sigla da UF (formato do checkout). */
const BR_UF_BY_REGION: Record<string, string> = {
  acre: "ac", alagoas: "al", amapa: "ap", amazonas: "am", bahia: "ba", ceara: "ce",
  "distrito federal": "df", "federal district": "df", "espirito santo": "es", goias: "go",
  maranhao: "ma", "mato grosso": "mt", "mato grosso do sul": "ms", "minas gerais": "mg",
  para: "pa", paraiba: "pb", parana: "pr", pernambuco: "pe", piaui: "pi",
  "rio de janeiro": "rj", "rio grande do norte": "rn", "rio grande do sul": "rs",
  rondonia: "ro", roraima: "rr", "santa catarina": "sc", "sao paulo": "sp",
  sergipe: "se", tocantins: "to",
};

function toBrUf(region?: string): string | undefined {
  if (!region) return undefined;
  const raw = region.trim();
  if (!raw) return undefined;
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toLowerCase();
  const key = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return BR_UF_BY_REGION[key] ?? key;
}

async function lookupGeo(ip: string): Promise<GeoInfo> {

  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.at < GEO_TTL_MS) return cached.geo;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1200);
  try {
    // geojs: gratuito, sem chave, retorna cidade/região/país. CEP não vem, mas
    // cidade+estado+país já elevam bastante a match quality.
    const res = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`geojs HTTP ${res.status}`);
    const d = await res.json() as {
      city?: string;
      region?: string;
      country_code?: string;
    };
    const geo: GeoInfo = {
      city: d.city || undefined,
      // O Meta casa melhor com a sigla do estado (mesmo formato que o checkout envia).
      state: toBrUf(d.region) || undefined,
      country: d.country_code?.toLowerCase() || undefined,
    };

    geoCache.set(ip, { at: Date.now(), geo });
    return geo;
  } finally {
    clearTimeout(timer);
  }
}

/** Preenche city/state/zip/country ausentes. Nunca sobrescreve dado real. */
async function enrichGeoFromIp(req: Request, u: CapiUserData): Promise<void> {
  const needsGeo = !u.city || !u.state || !u.country;
  if (!needsGeo) return;

  const fromHeaders = geoFromHeaders(req);
  if (!u.city && fromHeaders.city) u.city = fromHeaders.city;
  if (!u.state && fromHeaders.state) u.state = fromHeaders.state;
  if (!u.zip && fromHeaders.zip) u.zip = fromHeaders.zip;
  if (!u.country && fromHeaders.country) u.country = fromHeaders.country;

  const ip = u.client_ip;
  const isPublicIp = ip && !/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1)/.test(ip);
  if ((!u.city || !u.state) && isPublicIp) {
    const geo = await lookupGeo(ip!);
    if (!u.city && geo.city) u.city = geo.city;
    if (!u.state && geo.state) u.state = geo.state;
    if (!u.country && geo.country) u.country = geo.country;
  }

  // O Meta exige país; o público do site é 100% BR.
  if (!u.country) u.country = "br";
}



async function buildUserData(u: CapiUserData) {
  const out: Record<string, unknown> = {};
  const em = await hashIfPresent(u.email);
  const ph = await hashIfPresent(normalizeBrPhone(u.phone));
  const fn = await hashIfPresent(u.first_name);
  const ln = await hashIfPresent(u.last_name);
  const ct = await hashIfPresent(u.city?.replace(/\s+/g, ""));
  const st = await hashIfPresent(u.state);
  const zp = await hashIfPresent(u.zip?.replace(/\D/g, ""));
  const country = await hashIfPresent(u.country || "br");
  const dob = await hashIfPresent(u.date_of_birth?.replace(/\D/g, ""));
  const ge = await hashIfPresent(u.gender);

  // external_id: send order_id (raw) + cpf hashed for stronger matching
  const extIds: string[] = [];
  if (u.external_id) {
    const arr = Array.isArray(u.external_id) ? u.external_id : [u.external_id];
    for (const v of arr) {
      const h = await hashIfPresent(v);
      if (h) extIds.push(h);
    }
  }
  if (u.cpf) {
    const cpfHash = await hashIfPresent(u.cpf.replace(/\D/g, ""));
    if (cpfHash && !extIds.includes(cpfHash)) extIds.push(cpfHash);
  }

  if (em) out.em = [em];
  if (ph) out.ph = [ph];
  if (fn) out.fn = [fn];
  if (ln) out.ln = [ln];
  if (ct) out.ct = [ct];
  if (st) out.st = [st];
  if (zp) out.zp = [zp];
  if (country) out.country = [country];
  if (dob) out.db = [dob];
  if (ge) out.ge = [ge];
  if (extIds.length > 0) out.external_id = extIds;
  if (u.fbp) out.fbp = u.fbp;
  if (u.fbc) out.fbc = u.fbc;
  if (u.client_ip) out.client_ip_address = u.client_ip;
  if (u.user_agent) out.client_user_agent = u.user_agent;
  return out;
}

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// Helper to get configuration from DB
const getConfig = async (key: string): Promise<string | undefined> => {
  const { data } = await supabaseAdmin
    .from("configurations")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return data?.value || Deno.env.get(key);
};

async function recordAttempt(row: {
  order_id?: string | null;
  event_name: string;
  event_id: string;
  source: string;
  attempt_status: "success" | "failure";
  http_status?: number | null;
  response_body?: unknown;
  error_message?: string | null;
}) {
  try {
    await supabaseAdmin.from("capi_event_logs").insert({
      order_id: row.order_id || null,
      event_name: row.event_name,
      event_id: row.event_id,
      source: row.source,
      attempt_status: row.attempt_status,
      http_status: row.http_status ?? null,
      response_body: row.response_body ?? null,
      error_message: row.error_message ?? null,
    });
  } catch (e) {
    console.error("Failed to write capi_event_logs", e);
  }
}

const GRAPH_VERSION = "v26.0";

/**
 * Até 3 tentativas (0,5s e 1,5s de espera) quando o Meta falha por rede,
 * limite (429) ou erro 5xx. Erros 4xx de payload não melhoram repetindo.
 */
async function postWithRetry(url: string, body: string): Promise<{ res: Response; text: string }> {
  const delays = [500, 1500];
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= delays.length) return { res, text };
    } catch (e) {
      if (attempt >= delays.length) throw e;
    }
    await new Promise((r) => setTimeout(r, delays[attempt]));
  }
}

/** A destination = one pixel + its own access token. */
interface PixelTarget {
  pixelId: string;
  token: string;
  /** Suffix appended to the dedupe/log key so each pixel is tracked separately. */
  slot: number;
}

/**
 * Resolve every configured destination. Slot 1 keeps the historical keys
 * (META_PIXEL_ID / META_CAPI_ACCESS_TOKEN); extra pixels use _2, _3, ...
 * A pixel is only used when BOTH its id and its own token are present, so an
 * event can never be sent to a pixel with the wrong account's token.
 */
async function resolveTargets(): Promise<PixelTarget[]> {
  const targets: PixelTarget[] = [];
  for (let slot = 1; slot <= 5; slot++) {
    const idKey = slot === 1 ? "META_PIXEL_ID" : `META_PIXEL_ID_${slot}`;
    const tokenKey = slot === 1 ? "META_CAPI_ACCESS_TOKEN" : `META_CAPI_ACCESS_TOKEN_${slot}`;
    const pixelId = (await getConfig(idKey))?.trim();
    const token = (await getConfig(tokenKey))?.trim();
    if (!pixelId || !token) continue;
    if (targets.some((t) => t.pixelId === pixelId)) continue; // never send twice to the same pixel
    targets.push({ pixelId, token, slot });
  }
  return targets;
}

/** Dedupe/log key: slot 1 keeps the raw event_id for backwards compatibility. */
function logKeyFor(eventId: string, target: PixelTarget): string {
  return target.slot === 1 ? eventId : `${eventId}@px${target.pixelId}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Loja desativada: ninguém de fora pode enviar eventos de compra à conta de anúncios.
  const closed = legacyStoreClosed();
  if (closed) return closed;

  const targets = await resolveTargets();
  const TEST_EVENT_CODE = Deno.env.get("META_TEST_EVENT_CODE") || undefined;

  // Tracking is optional: if no pixel is configured yet, no-op silently
  // instead of surfacing a 500 to the storefront.
  if (targets.length === 0) {
    console.log("Meta CAPI not configured — skipping event");
    return new Response(JSON.stringify({ ok: true, skipped: "not_configured" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: CapiEventBody;
  try {
    body = (await req.json()) as CapiEventBody;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body?.event_name || !body?.event_id || !body?.user_data) {
    return new Response(JSON.stringify({ error: "Invalid payload" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const source = body.source || "client";

  // Tráfego/pedido de teste: só segue para o Meta com test_event_code.
  if (body.test_event === true && !TEST_EVENT_CODE) {
    console.log("Meta CAPI test event skipped", { event_name: body.event_name, event_id: body.event_id });
    return new Response(JSON.stringify({ ok: true, skipped: "test_event" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.user_data.client_ip) {
    // cf-connecting-ip é o IP real quando há Cloudflare na frente; x-forwarded-for
    // pode carregar proxies intermediários.
    const cf = req.headers.get("cf-connecting-ip");
    const fwd = req.headers.get("x-forwarded-for");
    if (cf) body.user_data.client_ip = cf.trim();
    else if (fwd) body.user_data.client_ip = fwd.split(",")[0].trim();
  }
  if (!body.user_data.user_agent) {
    const ua = req.headers.get("user-agent");
    if (ua) body.user_data.user_agent = ua;
  }

  // Enriquecimento geográfico: PageView/ViewContent/AddToCart chegam sem nenhum
  // dado do cliente (ele ainda não digitou nada), o que derrubava a match
  // quality do Meta para ~6/10 em CEP/cidade/estado. Derivamos esses campos do
  // IP — prática aceita pelo Meta — e só preenchemos o que estiver vazio, então
  // dados reais do checkout sempre têm prioridade.
  try {
    await enrichGeoFromIp(req, body.user_data);
  } catch (e) {
    console.error("meta-capi geo enrichment failed", e);
  }


  // Build the hashed event body ONCE and reuse it for every pixel: identical
  // event_id + identical payload means Meta itself also dedupes per pixel.
  let event: Record<string, unknown>;
  try {
    event = {
      event_name: body.event_name,
      event_time: body.event_time ?? Math.floor(Date.now() / 1000),
      event_id: body.event_id,
      action_source: body.action_source || "website",
      event_source_url: body.source_url,
      user_data: await buildUserData(body.user_data),
      custom_data: body.custom_data,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("meta-capi hashing failed", { event_id: body.event_id, error: msg });
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const payload: Record<string, unknown> = { data: [event], partner_agent: "lovable" };
  // Só pedidos/visitas de teste (?test=1) vão para "Eventos de teste": vendas
  // reais nunca recebem o código, mesmo com META_TEST_EVENT_CODE configurado.
  if (TEST_EVENT_CODE && body.test_event === true) payload.test_event_code = TEST_EVENT_CODE;
  const payloadJson = JSON.stringify(payload);

  const results = await Promise.all(
    targets.map(async (target) => {
      const logKey = logKeyFor(body.event_id, target);

      // Per-pixel dedupe: a success on pixel A must never block pixel B.
      try {
        const { data: existingSuccess } = await supabaseAdmin
          .from("capi_event_logs")
          .select("id")
          .eq("event_name", body.event_name)
          .eq("event_id", logKey)
          .eq("attempt_status", "success")
          .limit(1)
          .maybeSingle();

        if (existingSuccess) {
          console.log("Meta CAPI duplicate skipped", {
            event_name: body.event_name,
            event_id: logKey,
            pixel_id: target.pixelId,
            source,
          });
          return { pixel_id: target.pixelId, ok: true, skipped: "duplicate_event_id" as const };
        }
      } catch (e) {
        // A dedupe read failure must not drop the event; worst case Meta dedupes.
        console.error("meta-capi dedupe check failed", e);
      }

      try {
        const url = `https://graph.facebook.com/${GRAPH_VERSION}/${target.pixelId}/events?access_token=${encodeURIComponent(target.token)}`;
        const { res, text } = await postWithRetry(url, payloadJson);
        let data: unknown = null;
        try { data = JSON.parse(text); } catch { /* keep text */ }

        if (!res.ok) {
          console.error("Meta CAPI error", {
            status: res.status,
            event_id: logKey,
            pixel_id: target.pixelId,
            body: text,
          });
          await recordAttempt({
            order_id: body.order_id,
            event_name: body.event_name,
            event_id: logKey,
            source: `${source}:px${target.pixelId}`,
            attempt_status: "failure",
            http_status: res.status,
            response_body: data ?? { raw: text },
            error_message: `HTTP ${res.status}`,
          });
          return { pixel_id: target.pixelId, ok: false, status: res.status, details: data ?? text };
        }

        console.log("Meta CAPI ok", {
          event_name: body.event_name,
          event_id: logKey,
          pixel_id: target.pixelId,
          source,
        });
        await recordAttempt({
          order_id: body.order_id,
          event_name: body.event_name,
          event_id: logKey,
          source: `${source}:px${target.pixelId}`,
          attempt_status: "success",
          http_status: res.status,
          response_body: data,
        });
        return { pixel_id: target.pixelId, ok: true, response: data };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("meta-capi exception", { event_id: logKey, pixel_id: target.pixelId, error: msg });
        await recordAttempt({
          order_id: body.order_id,
          event_name: body.event_name,
          event_id: logKey,
          source: `${source}:px${target.pixelId}`,
          attempt_status: "failure",
          error_message: msg,
        });
        return { pixel_id: target.pixelId, ok: false, error: msg };
      }
    }),
  );

  const anyOk = results.some((r) => r.ok);
  return new Response(JSON.stringify({ ok: anyOk, results }), {
    // Only fail the caller when EVERY pixel failed — one bad token must not
    // break the storefront or the webhook flow.
    status: anyOk ? 200 : 502,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
