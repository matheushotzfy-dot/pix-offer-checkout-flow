import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { postUtmify } from "../../supabase/functions/_shared/utmify-http";

const payload = { orderId: "order-123", status: "paid", approvedDate: "2026-12-14 20:00:00" };
// jsdom lacks AbortSignal.timeout; the injected HTTP fake never needs a timer.
beforeEach(() => vi.stubGlobal("AbortSignal", { timeout: () => undefined }));
afterEach(() => vi.unstubAllGlobals());
describe("envio confiável à UTMify", () => {
  it("retenta instabilidade sem mudar pedido, parâmetros ou datas", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(new Response("limited", { status: 429 }))
      .mockResolvedValueOnce(new Response('{"OK":true}', { status: 200 }));
    expect((await postUtmify("test-token", payload, request, async () => {})).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.map(([, options]) => options?.body)).toEqual(Array(3).fill(JSON.stringify(payload)));
  });
  it("não repete rejeição de dados", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("invalid", { status: 400 }));
    expect((await postUtmify("test-token", payload, request, async () => {})).status).toBe(400);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("interrompe após três falhas de rede", async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await expect(postUtmify("test-token", payload, request, async () => {})).rejects.toThrow("three attempts");
    expect(request).toHaveBeenCalledTimes(3);
  });
  it("não envia sem credencial", async () => {
    const request = vi.fn<typeof fetch>();
    await expect(postUtmify("", payload, request)).rejects.toThrow("not configured");
    expect(request).not.toHaveBeenCalled();
  });
});