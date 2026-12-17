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
    expect(result.from).toEqual({ name: "ConX Brasil Express", address: "rastreio@guardachuvavip.com" });
    expect(result.to).toEqual([{ address: "test@example.com" }]);
    expect(result.tags).toEqual({ type: "order_confirmation" });
  });
  it("recusa destinatário inválido antes de chamar o provedor", () => {
    expect(() => twilioSiteMessage({ ...mail, to: ["invalido"] })).toThrow("Invalid email recipient");
  });
  it("retorna falha, não sucesso, quando Twilio rejeita a mensagem", async () => {
    vi.stubGlobal("Deno", { env: { get: () => "test-only-secret" } });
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
    vi.stubGlobal("Deno", { env: { get: () => "test-only-secret" } });
    const fetch = vi.fn().mockResolvedValue(Response.json({ operationId: "test-operation" }, { status: 202 }));
    vi.stubGlobal("fetch", fetch);
    const response = await sendSiteEmail(mail);
    expect(await response.json()).toEqual({ ok: true, provider: "twilio", operation_id: "test-operation" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});