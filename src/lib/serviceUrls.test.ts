import { describe, expect, it } from "vitest";
import { apiOrigin, LEGACY_API_URL, PUBLIC_API_URL, PUBLIC_SITE_URL, siteOrigin } from "./host";
import { ENDPOINT, resolveWebhookInput, webhookUrl } from "./serviceUrls";

describe("endereço de recebimento de pedidos", () => {
  it("aponta para a função de recebimento do próprio backend", () => {
    expect(new URL(ENDPOINT).pathname).toBe("/functions/v1/track-ingest");
    expect(webhookUrl("store-a-key")).toBe(`${ENDPOINT}?key=store-a-key`);
  });
  it("aceita o link completo copiado do painel sem alterar a identificação da loja", () => {
    expect(resolveWebhookInput(` ${ENDPOINT}?key=store-b-key `)).toBe(webhookUrl("store-b-key"));
  });
  it("nunca envia a chave para outro endereço", () => {
    const other = new URL(ENDPOINT);
    other.hostname = `${other.hostname}.evil.example`;
    expect(() => resolveWebhookInput(`${other.toString()}?key=private-key`)).toThrow();
    expect(() => resolveWebhookInput("https://example.org/functions/v1/track-ingest?key=private-key")).toThrow();
  });
  it("aceita o link do domínio próprio e o do endereço antigo, sempre devolvendo o endereço atual", () => {
    expect(resolveWebhookInput(`${PUBLIC_API_URL}/functions/v1/track-ingest?key=store-c-key`)).toBe(webhookUrl("store-c-key"));
    expect(resolveWebhookInput(`${LEGACY_API_URL}/functions/v1/track-ingest?key=store-d-key`)).toBe(webhookUrl("store-d-key"));
    expect(() => resolveWebhookInput(`${PUBLIC_API_URL}/functions/v1/outra-funcao?key=store-c-key`)).toThrow();
  });
  it("recusa link sem identificação da loja", () => {
    expect(() => resolveWebhookInput(ENDPOINT)).toThrow();
  });
  it("usa o domínio próprio em produção e o endereço aberto nos testes", () => {
    expect(apiOrigin("conxrastreiosbrasil.com")).toBe("https://api.conxrastreiosbrasil.com");
    expect(apiOrigin("painel.conxrastreiosbrasil.com")).toBe("https://api.conxrastreiosbrasil.com");
    expect(apiOrigin("localhost")).toBe(LEGACY_API_URL);
    // O rastreio nunca aponta para o endereço do painel.
    expect(siteOrigin("painel.conxrastreiosbrasil.com")).toBe(PUBLIC_SITE_URL);
    expect(siteOrigin("www.conxrastreiosbrasil.com")).toBe("https://conxrastreiosbrasil.com");
    expect(siteOrigin("localhost")).toBe(window.location.origin);
  });
});
