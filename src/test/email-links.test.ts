import { describe, expect, it, vi } from "vitest";
vi.stubGlobal("Deno", { env: { get: () => "https://guardachuvavip.com" } });
const { emailOrderLinks } = await import("../../supabase/functions/_shared/email-layout");
const id = "01234567-89ab-4cde-8fab-0123456789ab";
describe("Acesso ao pedido pelos e-mails", () => {
  it("direciona rastreio e reembolso ao código da compra", () => {
    const links = emailOrderLinks(id);
    expect(links.tracking).toBe("https://guardachuvavip.com/rastreio/01234567");
    expect(links.refund).toBe("https://guardachuvavip.com/reembolso/01234567");
  });
  it("preserva a chave original de acesso sem confundir o pedido com a remessa", () => {
    const links = emailOrderLinks(id, "test token/+", "89ABCDEF");
    expect(links.tracking).toBe("https://guardachuvavip.com/rastreio/89ABCDEF");
    expect(links.refund).toBe("https://guardachuvavip.com/reembolso/01234567?t=test%20token%2F%2B");
    expect(links.payment).toBe(`https://guardachuvavip.com/pix/${id}?t=test%20token%2F%2B`);
    expect(links.order).toBe(`https://guardachuvavip.com/obrigado/${id}?t=test%20token%2F%2B`);
  });
});
