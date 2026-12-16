import { describe, expect, it } from "vitest";
import { purchaseLinkToken, savedPurchaseToken } from "../lib/refund-access";

const id = "7436cddd-74e4-4e3d-a174-70f4ae80e6a8";
const token = "test-only-high-entropy-purchase-token";
describe("Acesso ao reembolso sem novo e-mail", () => {
  it("recupera a chave da compra feita no mesmo aparelho", () => {
    expect(savedPurchaseToken(id, [{ getItem: key => key === `order_token:${id}` ? token : null }])).toBe(token);
    expect(savedPurchaseToken("another-order", [{ getItem: key => key === `order_token:${id}` ? token : null }])).toBe("");
  });
  it("usa o armazenamento alternativo se o primeiro estiver bloqueado", () => {
    expect(savedPurchaseToken(id, [{ getItem: () => { throw new Error("denied"); } }, { getItem: () => token }])).toBe(token);
  });
  it("aceita o link original do e-mail e da página de pagamento", () => {
    for (const path of [`reembolso/${id.slice(0, 8)}`, `obrigado/${id}`, `pix/${id}`]) {
      expect(purchaseLinkToken(`https://guardachuvavip.com/${path}?t=${token}`, id)).toBe(token);
    }
  });
  it("não aceita só CPF/código nem link de outra compra como confirmação", () => {
    expect(purchaseLinkToken("52998224725", id)).toBe("");
    expect(purchaseLinkToken(`https://guardachuvavip.com/reembolso/${id.slice(0, 8)}`, id)).toBe("");
    expect(purchaseLinkToken(`https://guardachuvavip.com/reembolso/12345678?t=${token}`, id)).toBe("");
  });
});