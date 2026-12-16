// Avisos operacionais no WhatsApp.
//
// Provedores suportados (escolhido em configurations.ALERT_WHATSAPP_PROVIDER):
//   - "callmebot" (padrão): grátis, exige apenas telefone + apikey do CallMeBot.
//   - "zapi":      Z-API (instance/token/client-token).
//   - "webhook":   POST genérico em ALERT_WHATSAPP_WEBHOOK_URL com { text }.
//
// Nunca lança: um alerta que falha jamais pode derrubar checkout ou cron.
// Anti-spam: cada chave de alerta só reenvia depois de `throttleMinutes`,
// controlado pela própria tabela error_logs (sem tabela nova).

type SBLike = {
  from: (table: string) => any;
};

export interface AlertInput {
  /** Identificador estável do tipo de alerta (usado no anti-spam). */
  key: string;
  /** Texto já pronto, enviado como está para o WhatsApp. */
  text: string;
  /** Minutos de silêncio após um envio da mesma chave. Padrão: 30. */
  throttleMinutes?: number;
}

const CONFIG_KEYS = [
  "ALERT_WHATSAPP_PROVIDER",
  "ALERT_WHATSAPP_PHONE",
  "ALERT_WHATSAPP_APIKEY",
  "ALERT_WHATSAPP_WEBHOOK_URL",
  "ALERT_WHATSAPP_ENABLED",
  "ZAPI_INSTANCE",
  "ZAPI_TOKEN",
  "ZAPI_CLIENT_TOKEN",
] as const;

async function loadAlertConfig(supabase: SBLike): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const { data } = await supabase
      .from("configurations")
      .select("key, value")
      .in("key", CONFIG_KEYS as unknown as string[]);
    for (const row of (data ?? []) as Array<{ key: string; value: string }>) {
      if (row?.value) out[row.key] = row.value.trim();
    }
  } catch (_e) { /* silencioso */ }
  return out;
}

/** Já mandamos esse mesmo alerta há pouco tempo? */
async function recentlySent(supabase: SBLike, key: string, minutes: number): Promise<boolean> {
  try {
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const { data } = await supabase
      .from("error_logs")
      .select("id")
      .eq("source", "alerts")
      .eq("scope", key)
      .eq("severity", "info")
      .gte("created_at", since)
      .limit(1);
    return Array.isArray(data) && data.length > 0;
  } catch (_e) {
    return false;
  }
}

async function record(supabase: SBLike, key: string, text: string, ok: boolean, info: unknown) {
  try {
    await supabase.from("error_logs").insert([{
      source: "alerts",
      scope: key,
      severity: ok ? "info" : "warn",
      message: text.slice(0, 2000),
      details: JSON.parse(JSON.stringify({ delivered: ok, info })),
    }]);
  } catch (_e) { /* silencioso */ }
}

async function deliver(cfg: Record<string, string>, text: string): Promise<{ ok: boolean; info: unknown }> {
  const provider = (cfg.ALERT_WHATSAPP_PROVIDER || "callmebot").toLowerCase();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    if (provider === "webhook") {
      const url = cfg.ALERT_WHATSAPP_WEBHOOK_URL;
      if (!url) return { ok: false, info: "ALERT_WHATSAPP_WEBHOOK_URL ausente" };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, phone: cfg.ALERT_WHATSAPP_PHONE ?? null }),
        signal: ctrl.signal,
      });
      return { ok: res.ok, info: res.status };
    }

    if (provider === "zapi") {
      const { ZAPI_INSTANCE: inst, ZAPI_TOKEN: tok, ZAPI_CLIENT_TOKEN: client } = cfg;
      const phone = cfg.ALERT_WHATSAPP_PHONE;
      if (!inst || !tok || !phone) return { ok: false, info: "credenciais Z-API incompletas" };
      const res = await fetch(`https://api.z-api.io/instances/${inst}/token/${tok}/send-text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(client ? { "Client-Token": client } : {}),
        },
        body: JSON.stringify({ phone, message: text }),
        signal: ctrl.signal,
      });
      return { ok: res.ok, info: res.status };
    }

    // CallMeBot (padrão)
    const phone = cfg.ALERT_WHATSAPP_PHONE;
    const apikey = cfg.ALERT_WHATSAPP_APIKEY;
    if (!phone || !apikey) return { ok: false, info: "telefone/apikey do CallMeBot ausentes" };
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: ctrl.signal });
    return { ok: res.ok, info: res.status };
  } catch (e) {
    return { ok: false, info: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dispara um alerta no WhatsApp respeitando anti-spam.
 * Retorna true apenas quando a mensagem realmente saiu.
 */
export async function sendWhatsAppAlert(supabase: SBLike, input: AlertInput): Promise<boolean> {
  try {
    const cfg = await loadAlertConfig(supabase);
    if ((cfg.ALERT_WHATSAPP_ENABLED || "true").toLowerCase() === "false") return false;

    const throttle = input.throttleMinutes ?? 30;
    if (throttle > 0 && await recentlySent(supabase, input.key, throttle)) return false;

    const { ok, info } = await deliver(cfg, input.text);
    await record(supabase, input.key, input.text, ok, info);
    if (!ok) console.error("whatsapp-alert falhou", { key: input.key, info });
    return ok;
  } catch (e) {
    console.error("whatsapp-alert erro inesperado", String(e));
    return false;
  }
}
