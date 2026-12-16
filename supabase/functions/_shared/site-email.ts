import { sendTwilioEmail } from "./twilio-email.ts";
import { FROM_EMAIL } from "./email-sender.ts";

export interface SiteEmail {
  from?: string;
  to: string[];
  reply_to?: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
}

export function twilioSiteMessage(mail: SiteEmail) {
  const from = /^(.*?)\s*<([^<>]+)>$/.exec(FROM_EMAIL);
  if (!from) throw new Error("Invalid sender configuration");
  if (!mail.to.length || mail.to.some(address => !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(address))) throw new Error("Invalid email recipient");
  if (!mail.subject.trim() || !mail.html.trim()) throw new Error("Empty email content");
  return {
    from: { name: from[1].trim(), address: from[2] },
    to: mail.to.map(address => ({ address })),
    subject: mail.subject,
    html: mail.html,
    text: mail.text ?? mail.html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    headers: mail.headers,
    tags: Object.fromEntries((mail.tags ?? []).map(tag => [tag.name, tag.value])),
  };
}

/** Only Twilio is called. A success means provider acceptance, not inbox placement. */
export async function sendSiteEmail(mail: SiteEmail): Promise<Response> {
  try {
    const operationId = await sendTwilioEmail(twilioSiteMessage(mail));
    console.log("site email accepted", { provider: "twilio", operation_id: operationId });
    return Response.json({ ok: true, provider: "twilio", operation_id: operationId });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Email send failed";
    console.error("site email failed", detail);
    return Response.json({ error: "twilio_email_failed", details: detail }, { status: 502 });
  }
}