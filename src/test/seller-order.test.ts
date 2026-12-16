import { describe, expect, it, vi } from "vitest";

// Os módulos compartilhados com o servidor leem variáveis pelo Deno.
vi.hoisted(() => { (globalThis as { Deno?: unknown }).Deno ??= { env: { get: () => undefined } }; });
import { parseSellerOrder, trackingCode } from "../../supabase/functions/_shared/seller-order";
import { sellerItems, shipmentItems } from "../../supabase/functions/_shared/shipping-brand";
import { refundItems } from "../../supabase/functions/_shared/refund-rules";

const base = {
  client_reference_id: "pedido-1",
  product_name: "Tênis Runner Pro",
  product_image_url: "https://loja.example/tenis.jpg",
  quantity: 2,
  amount_cents: 29990,
  customer_name: "Maria Silva",
  customer_cpf: "529.982.247-25",
  customer_email: "Maria@Exemplo.com",
  customer_phone: "(11) 99999-8888",
  cep: "01310-100",
  address_street: "Av. Paulista",
  address_number: "1000",
  address_neighborhood: "Bela Vista",
  address_city: "São Paulo",
  address_state: "sp",
};

describe("pedido enviado pelo checkout do vendedor", () => {
  it("normaliza CPF, telefone, CEP, e-mail e UF e guarda o produto com foto e quantidade", () => {
    const r = parseSellerOrder(base);
    expect(r.ok).toBe(true);
    if (r.ok !== true) return;
    expect(r.order).toMatchObject({
      external_reference: "pedido-1", customer_cpf: "52998224725", customer_phone: "11999998888", cep: "01310100",
      customer_email: "maria@exemplo.com", address_state: "SP", amount_cents: 29990,
    });
    expect(r.order.items).toEqual([{ name: "Tênis Runner Pro", image_url: "https://loja.example/tenis.jpg", quantity: 2, amount_cents: null, description: null }]);
  });

  it("aceita vários produtos na lista items", () => {
    const { product_name: _n, product_image_url: _i, quantity: _q, ...rest } = base;
    const r = parseSellerOrder({ ...rest, items: [
      { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 1, amount_cents: 5990 },
      { name: "Boné", image_url: "https://loja.example/b.jpg", quantity: 3 },
    ] });
    expect(r.ok).toBe(true);
    if (r.ok !== true) return;
    expect(r.order.items.map((i) => [i.name, i.quantity])).toEqual([["Camiseta", 1], ["Boné", 3]]);
  });

  it("recusa campos obrigatórios ausentes e lista cada um", () => {
    const r = parseSellerOrder({ product_name: "X" });
    expect(r.ok).toBe(false);
    if (r.ok !== false) return;
    expect(r.invalid_fields).toEqual(expect.arrayContaining(["product_image_url", "quantity", "amount_cents", "customer_name", "customer_cpf", "customer_email", "customer_phone", "cep", "address_street", "address_number", "address_neighborhood", "address_city", "address_state"]));
  });

  it("recusa CPF inválido, UF por extenso e foto que não seja https", () => {
    const r = parseSellerOrder({ ...base, customer_cpf: "11111111111", address_state: "São Paulo", product_image_url: "http://loja.example/tenis.jpg" });
    expect(r.ok).toBe(false);
    if (r.ok !== false) return;
    expect(r.invalid_fields).toEqual(expect.arrayContaining(["customer_cpf", "address_state", "product_image_url"]));
  });

  it("recusa lista de produtos vazia ou acima de 20 itens", () => {
    expect(parseSellerOrder({ ...base, items: [] }).ok).toBe(false);
    const many = Array.from({ length: 21 }, () => ({ name: "A", image_url: "https://loja.example/a.jpg", quantity: 1 }));
    expect(parseSellerOrder({ ...base, items: many }).ok).toBe(false);
  });

  it("o código de rastreio são os 8 primeiros caracteres do pedido, em maiúsculas", () => {
    expect(trackingCode("a7b2c9d1-0000-4000-8000-000000000000")).toBe("A7B2C9D1");
  });
});

describe("produtos do vendedor no rastreio, nos e-mails e no reembolso", () => {
  const order = { store_id: "s1", offer_type: "seller", quantity: 4, items: [
    { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 1 },
    { name: "Boné", image_url: "javascript:alert(1)", quantity: 3 },
  ] };

  it("mostra nome e quantidade enviados pela loja, e nunca uma foto que não seja https", () => {
    expect(sellerItems(order)).toEqual([
      { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 1 },
      { name: "Boné", image_url: "", quantity: 3 },
    ]);
    expect(shipmentItems(order)).toEqual(["1× Camiseta", "3× Boné"]);
  });

  it("o reembolso lista exatamente os produtos daquele pedido", () => {
    expect(refundItems(order).map((i) => [i.title, i.quantity])).toEqual([["Camiseta", 1], ["Boné", 3]]);
  });

  it("pedido antigo da loja continua com o produto da loja antiga", () => {
    expect(sellerItems({ offer_type: "single", quantity: 1 })).toEqual([]);
    expect(refundItems({ offer_type: "single", quantity: 1 })[0].title).toBe("Guarda-chuva Dobrável Vivenpro");
  });
});
