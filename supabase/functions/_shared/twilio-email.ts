/**
 * Envio de e-mail pela API de e-mail da Twilio: direto com credenciais
 * próprias (VPS) ou pelo gateway de conexões do Lovable.
 *
 * Twilio é o único provedor em produção. Quem chama entrega assunto,
 * HTML e texto já prontos, e a única diferença é o provedor que entrega.
 *
 * As credenciais ficam na conexão da Twilio; a função só vê a chave do
 * gateway, nunca a chave da Twilio.
 */

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_twilio_email_2";
/** API de e-mail da Twilio, chamada direto quando o servidor tem credenciais próprias (VPS). */
const TWILIO_EMAIL_URL = "https://comms.twilio.com/v1/Emails";

/**
 * Fora do Lovable usa credenciais próprias da Twilio, por Basic Auth:
 * TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET (recomendado) ou
 * TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN. Sem elas, usa o gateway do Lovable.
 */
function twilioAuth(): { url: string; headers: Record<string, string> } {
  const user = Deno.env.get("TWILIO_API_KEY_SID") || Deno.env.get("TWILIO_ACCOUNT_SID");
  const pass = Deno.env.get("TWILIO_API_KEY_SID") ? Deno.env.get("TWILIO_API_KEY_SECRET") : Deno.env.get("TWILIO_AUTH_TOKEN");
  if (user && pass) {
    return { url: TWILIO_EMAIL_URL, headers: { Authorization: `Basic ${btoa(`${user}:${pass}`)}` } };
  }
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const connectionKey = Deno.env.get("UDC_TWILIO_EMAIL_2_API_KEY");
  if (!lovableKey || !connectionKey) {
    throw new Error("Twilio não configurada: defina TWILIO_API_KEY_SID e TWILIO_API_KEY_SECRET");
  }
  return {
    url: `${GATEWAY_URL}/v1/Emails`,
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey },
  };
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

/** Retorna o operationId da Twilio; lança com o status e o corpo do erro. */
export async function sendTwilioEmail(mail: TwilioEmailInput): Promise<string> {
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
