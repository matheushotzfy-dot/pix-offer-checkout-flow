/**
 * Envio de e-mail pela API de e-mail da Twilio, através do gateway de
 * conexões do Lovable.
 *
 * Twilio é o único provedor em produção. Quem chama entrega assunto,
 * HTML e texto já prontos, e a única diferença é o provedor que entrega.
 *
 * As credenciais ficam na conexão da Twilio; a função só vê a chave do
 * gateway, nunca a chave da Twilio.
 */

const GATEWAY_URL = "https://connector-gateway.lovable.dev/udc_twilio_email_2";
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
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");

  const connectionKey = Deno.env.get("UDC_TWILIO_EMAIL_2_API_KEY");
  if (!connectionKey) throw new Error("UDC_TWILIO_EMAIL_2_API_KEY is not configured");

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

  const response = await fetch(`${GATEWAY_URL}/v1/Emails`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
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
