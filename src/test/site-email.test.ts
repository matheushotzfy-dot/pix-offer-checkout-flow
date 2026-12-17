import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { twilioSiteMessage, sendSiteEmail } from "../../supabase/functions/_shared/site-email";
import { RESEND_ENABLED, TWILIO_ENABLED } from "../../supabase/functions/_shared/email-sender";

const mail = { to: ["test@example.com"], subject: "Pedido de teste", html: "<p>Compra de teste</p>", text: "Compra de teste", tags: [{ name: "type", value: "order_confirmation" }] };
afterEach(() => vi.unstubAllGlobals());
beforeEach(() => vi.stubGlobal("AbortSignal", { timeout: () => new AbortController().signal }));
describe("Somente Twilio envia os e-mails do site", () => {
  it("mantém Resend desligado e Twilio ligada", () => {
    expect(RESEND_ENABLED).toBe(false);
    expect(TWILIO_ENABLED).toBe(true);
  });
  it("mantém o remetente correto e adapta destinatários e etiquetas", () => {
    const result = twilioSiteMessage(mail);
    expect(result.from).toEqual({ name: "ConX Rastreio", address: "rastreio@conxrastreiosbrasil.com" });
    expect(result.to).toEqual([{ address: "test@example.com" }]);
    expect(result.tags).toEqual({ type: "order_confirmation" });
  });
  it("recusa destinatário inválido antes de chamar o provedor", () => {
    expect(() => twilioSiteMessage({ ...mail, to: ["invalido"] })).toThrow("Invalid email recipient");
  });
  it("retorna falha, não sucesso, quando Twilio rejeita a mensagem", async () => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k.startsWith("TWILIO_") ? "test-only-secret" : undefined) } });
    const fetch = vi.fn().mockResolvedValue(new Response("provider rejected", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    const response = await sendSiteEmail(mail);
    expect(response.status).toBe(502);
    expect((await response.json()).error).toBe("twilio_email_failed");
    expect(fetch.mock.calls[0][0]).toBe("https://comms.twilio.com/v1/Emails");
    expect(fetch.mock.calls[0][1].headers.Authorization).toMatch(/^Basic /);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("registra a operação aceita pela Twilio sem chamar Resend", async () => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k.startsWith("TWILIO_") ? "test-only-secret" : undefined) } });
    const fetch = vi.fn().mockResolvedValue(Response.json({ operationId: "test-operation" }, { status: 202 }));
    vi.stubGlobal("fetch", fetch);
    const response = await sendSiteEmail(mail);
    expect(await response.json()).toEqual({ ok: true, provider: "twilio", operation_id: "test-operation" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("usa o SendGrid quando SENDGRID_API_KEY existe, com o domínio autenticado", async () => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "SENDGRID_API_KEY" ? "SG.test-only" : undefined) } });
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 202, headers: { "x-message-id": "sg-123" } }));
    vi.stubGlobal("fetch", fetch);
    const response = await sendSiteEmail(mail);
    expect(await response.json()).toEqual({ ok: true, provider: "twilio", operation_id: "sg-123" });
    expect(fetch.mock.calls[0][0]).toBe("https://api.sendgrid.com/v3/mail/send");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer SG.test-only");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.from).toEqual({ email: "rastreio@conxrastreiosbrasil.com", name: "ConX Rastreio" });
    expect(body.personalizations[0].to).toEqual([{ email: "test@example.com" }]);
    expect(body.content.map((c: { type: string }) => c.type)).toEqual(["text/plain", "text/html"]);
  });
});
