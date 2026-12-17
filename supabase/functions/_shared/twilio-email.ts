/**
 * Envio de e-mail pela API de e-mail da Twilio, direto com as credenciais
 * do servidor (Basic Auth).
 *
 * Twilio é o único provedor em produção. Quem chama entrega assunto,
 * HTML e texto já prontos, e a única diferença é o provedor que entrega.
 *
 */

/** API de e-mail da Twilio, chamada direto quando o servidor tem credenciais próprias (VPS). */
const TWILIO_EMAIL_URL = "https://comms.twilio.com/v1/Emails";

/**
 * Credenciais próprias da Twilio, por Basic Auth:
 * TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET (recomendado) ou
 * TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN.
 */
function twilioAuth(): { url: string; headers: Record<string, string> } {
  const user = Deno.env.get("TWILIO_API_KEY_SID") || Deno.env.get("TWILIO_ACCOUNT_SID");
  const pass = Deno.env.get("TWILIO_API_KEY_SID") ? Deno.env.get("TWILIO_API_KEY_SECRET") : Deno.env.get("TWILIO_AUTH_TOKEN");
  if (user && pass) {
    return { url: TWILIO_EMAIL_URL, headers: { Authorization: `Basic ${btoa(`${user}:${pass}`)}` } };
  }
  throw new Error("E-mail não configurado: defina SENDGRID_API_KEY (ou TWILIO_API_KEY_SID e TWILIO_API_KEY_SECRET)");
}
declare const Deno: { env: { get(name: string): string | undefined } };

export interface TwilioEmailInput {
  from: { address: string; name: string };
  to: { address: string; name?: string }[];
  subject: string;
  html: string;
  text: string;
  /** Cabeçalhos personalizados. A Twilio não permite sobrescrever Reply-To. */
  headers?: Record<string, string>;
  /** Etiquetas de rastreio internas (objeto, não lista como no Resend). */
  tags?: Record<string, string>;
}

/** Envio pelo Twilio SendGrid (API v3), onde o domínio foi autenticado (DKIM via CNAME). */
async function sendViaSendGrid(mail: TwilioEmailInput, apiKey: string): Promise<string> {
  const headers = Object.fromEntries(Object.entries(mail.headers ?? {}).filter(([k]) => !/^(reply-to|from|to|subject|content-type)$/i.test(k)));
  const payload: Record<string, unknown> = {
    personalizations: [{ to: mail.to.map((r) => (r.name ? { email: r.address, name: r.name } : { email: r.address })) }],
    from: { email: mail.from.address, name: mail.from.name },
    reply_to: { email: mail.from.address, name: mail.from.name },
    subject: mail.subject,
    content: [{ type: "text/plain", value: mail.text }, { type: "text/html", value: mail.html }],
    tracking_settings: { click_tracking: { enable: false, enable_text: false }, open_tracking: { enable: false } },
  };
  if (Object.keys(headers).length) payload.headers = headers;
  if (mail.tags && Object.keys(mail.tags).length) payload.custom_args = mail.tags;
  const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`SendGrid failed [${response.status}]: ${body}`);
  return response.headers.get("x-message-id") ?? "";
}

/** Retorna o id do envio; lança com o status e o corpo do erro. Usa o SendGrid quando há SENDGRID_API_KEY. */
export async function sendTwilioEmail(mail: TwilioEmailInput): Promise<string> {
  const sendgridKey = Deno.env.get("SENDGRID_API_KEY");
  if (sendgridKey) return await sendViaSendGrid(mail, sendgridKey);
  const auth = twilioAuth();

  const content: Record<string, unknown> = {
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  };
  if (mail.headers && Object.keys(mail.headers).length > 0) {
    content.headers = mail.headers;
  }

  const payload: Record<string, unknown> = {
    from: { address: mail.from.address, name: mail.from.name },
    to: mail.to.map((recipient) =>
      recipient.name
        ? { address: recipient.address, name: recipient.name }
        : { address: recipient.address }
    ),
    content,
  };
  if (mail.tags && Object.keys(mail.tags).length > 0) payload.tags = mail.tags;

  const response = await fetch(auth.url, {
    method: "POST",
    headers: { ...auth.headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Twilio Email failed [${response.status}]: ${body}`);
  }

  try {
    const parsed = JSON.parse(body) as { operationId?: string };
    return parsed.operationId ?? "";
  } catch {
    // 202 sem corpo ainda é a Twilio aceitando o envio.
    return "";
  }
}
