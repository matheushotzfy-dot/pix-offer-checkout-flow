// Compra de créditos do SaaS de rastreio.
// Usuário autenticado escolhe um pacote; geramos um PIX na VeoPag e registramos
// a compra como pendente. O webhook da VeoPag (ou a reconsulta do painel) confirma
// na própria VeoPag e os créditos entram automaticamente na carteira da loja.
import { createClient } from "npm:@supabase/supabase-js@2.104.0";
import { createPixDeposit } from "../_shared/veopag-credits.ts";
import { settlePurchase } from "../_shared/veopag-settle.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** Pacotes fechados + personalizado (R$ 0,75 por requisição, mínimo 1.001). */
const PACKAGES: Record<string, { credits: number; amount_cents: number }> = {
  p50: { credits: 50, amount_cents: 6500 },
  p100: { credits: 100, amount_cents: 11500 },
  p500: { credits: 500, amount_cents: 45000 },
  p1000: { credits: 1000, amount_cents: 85000 },
};
const CUSTOM_RATE_CENTS = 75;
const CUSTOM_MIN = 1001;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const onlyDigits = (s: string) => s.replace(/\D/g, "");

function isValidCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

Deno.serve(async (req) => {
  // Créditos e painel do seller saíram do ar em 16/12/2026: a cobrança é por split fora daqui.
  if (Deno.env.get("SELLER_PANEL_OPEN") !== "true") {
    return new Response(JSON.stringify({ error: "endpoint disabled" }), { status: 410, headers: { "Content-Type": "application/json" } });
  }
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Autenticação: JWT do lojista logado.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "unauthorized" }, 401);
  const { data: userRes, error: uerr } = await admin.auth.getUser(token);
  if (uerr || !userRes.user) return json({ error: "unauthorized" }, 401);
  const user = userRes.user;

  let body: { action?: unknown; purchase_id?: unknown; package_key?: unknown; credits?: unknown; customer_name?: unknown; customer_cpf?: unknown };
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  if (!body || typeof body !== "object") return json({ error: "JSON inválido" }, 400);

  // Reconsulta de status (fallback caso o webhook atrase): só a dona da compra.
  if (body.action === "check") {
    const pid = typeof body.purchase_id === "string" ? body.purchase_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(pid)) return json({ error: "Compra inválida" }, 400);
    const { data: ownStore } = await admin.from("stores").select("id").eq("user_id", user.id).maybeSingle();
    const { data: own } = ownStore
      ? await admin.from("credit_purchases").select("id").eq("id", pid).eq("store_id", ownStore.id).maybeSingle()
      : { data: null };
    if (!own) return json({ error: "Compra não encontrada" }, 404);
    try {
      return json({ ok: true, result: await settlePurchase(admin, pid) });
    } catch (e) {
      console.error("credits-purchase check failed", e instanceof Error ? e.message : e);
      return json({ ok: true, result: "pending" });
    }
  }


  // Resolve pacote e valor.
  let credits: number;
  let amountCents: number;
  let packageKey: string;
  // Pacote personalizado temporariamente desabilitado (decisão do negócio).
  const CUSTOM_ENABLED = false;
  if (body.package_key === "custom" && !CUSTOM_ENABLED) {
    return json({ error: "Pacote personalizado indisponível no momento." }, 400);
  }
  if (body.package_key === "custom") {
    credits = Number(body.credits);
    if (!Number.isSafeInteger(credits) || credits < CUSTOM_MIN || credits > 1_000_000) {
      return json({ error: `Pacote personalizado a partir de ${CUSTOM_MIN} requisições.` }, 400);
    }
    amountCents = credits * CUSTOM_RATE_CENTS;
    packageKey = "custom";
  } else {
    const pkg = PACKAGES[String(body.package_key ?? "")];
    if (!pkg) return json({ error: "Pacote inválido" }, 400);
    credits = pkg.credits;
    amountCents = pkg.amount_cents;
    packageKey = String(body.package_key);
  }

  const name = (typeof body.customer_name === "string" ? body.customer_name : "").trim();
  const cpf = onlyDigits(typeof body.customer_cpf === "string" ? body.customer_cpf : "");
  if (!name || name.length > 120) return json({ error: "Informe o nome completo" }, 400);
  if (!isValidCpf(cpf)) return json({ error: "CPF inválido" }, 400);

  const { data: store } = await admin
    .from("stores")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!store) return json({ error: "Loja não encontrada" }, 404);

  // Registra a compra pendente; o ID dela é o external_id na VeoPag.
  const { data: purchase, error: pErr } = await admin
    .from("credit_purchases")
    .insert({ store_id: store.id, package_key: packageKey, credits, amount_cents: amountCents, status: "pending" })
    .select("id")
    .single();
  if (pErr || !purchase) {
    console.error("credits-purchase insert failed", pErr?.message);
    return json({ error: "Não foi possível iniciar a compra" }, 500);
  }

  const markFailed = () => admin.from("credit_purchases")
    .update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", purchase.id);

  let dep: { transactionId: string; qrcode: string };
  try {
    dep = await createPixDeposit({
      amountCents,
      externalId: purchase.id,
      callbackUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/credits-webhook`,
      payer: { name, email: user.email ?? "", document: cpf },
    });
  } catch (e) {
    console.error("credits-purchase veopag error", e instanceof Error ? e.message : e);
    await markFailed();
    const msg = e instanceof Error ? e.message : "";
    const code = msg.includes("credentials") ? "provider_auth_missing" : msg.includes("login") ? `provider_auth_${msg.replace(/\D/g, "")}` : "provider_error";
    return json({ error: "Falha ao gerar o PIX. Tente novamente.", code }, 502);
  }

  const { error: mapErr } = await admin.from("credit_purchases").update({
    pix_code: dep.qrcode,
    provider_order_id: dep.transactionId,
    updated_at: new Date().toISOString(),
  }).eq("id", purchase.id);
  if (mapErr) {
    console.error("credits-purchase mapping failed", mapErr.message);
    return json({ error: "Não foi possível registrar o PIX. Tente novamente." }, 500);
  }

  return json({
    ok: true,
    purchase_id: purchase.id,
    pix_code: dep.qrcode,
    pix_qr_image: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=${encodeURIComponent(dep.qrcode)}`,
    amount_cents: amountCents,
    credits,
  });
});
