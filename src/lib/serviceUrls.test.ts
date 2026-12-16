import { describe, expect, it } from "vitest";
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
  it("recusa link sem identificação da loja", () => {
    expect(() => resolveWebhookInput(ENDPOINT)).toThrow();
  });
});
