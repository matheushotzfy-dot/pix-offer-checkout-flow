import { describe, expect, it, vi } from "vitest";

// Os módulos compartilhados com o servidor leem variáveis pelo Deno.
vi.hoisted(() => { (globalThis as { Deno?: unknown }).Deno ??= { env: { get: () => undefined } }; });
import { cleanText, parseSellerOrder, trackingCode, ufForCep } from "../../supabase/functions/_shared/seller-order";
import { resolveSiteUrl, sellerItems, shipmentItems } from "../../supabase/functions/_shared/shipping-brand";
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

  it("recusa preço unitário negativo sem rejeitar item gratuito", () => {
    const item = { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 1 };
    const invalid = parseSellerOrder({ ...base, items: [{ ...item, amount_cents: -1 }] });
    expect(invalid.ok).toBe(false);
    if (invalid.ok === false) expect(invalid.invalid_fields).toContain("items.0.amount_cents");
    expect(parseSellerOrder({ ...base, items: [{ ...item, amount_cents: 0 }] }).ok).toBe(true);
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
      { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 1, amount_cents: null, description: null },
      { name: "Boné", image_url: "", quantity: 3, amount_cents: null, description: null },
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

describe("endereço, valores e descrições do pedido do vendedor", () => {
  it("recusa CEP que pertence a outro estado, porque a rota do rastreio segue o estado", () => {
    const r = parseSellerOrder({ ...base, address_state: "RJ" });
    expect(r.ok).toBe(false);
    if (r.ok !== false) return;
    expect(r.invalid_fields).toContain("cep");
    expect(r.message).toContain("este CEP é de SP");
  });

  it("aceita CEP do mesmo estado em todas as regiões", () => {
    const cases: Array<[string, string]> = [["20040-020", "RJ"], ["30130-010", "MG"], ["69005-040", "AM"], ["69301-380", "RR"],
      ["69900-062", "AC"], ["70040-010", "DF"], ["72800-000", "GO"], ["76801-059", "RO"], ["77001-002", "TO"], ["90010-150", "RS"]];
    for (const [cep, uf] of cases) {
      expect(ufForCep(cep.replace("-", ""))).toBe(uf);
      expect(parseSellerOrder({ ...base, cep, address_state: uf }).ok).toBe(true);
    }
  });

  it("recusa CEP que não existe em nenhuma faixa", () => {
    const r = parseSellerOrder({ ...base, cep: "00000-000" });
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.invalid_fields).toContain("cep");
  });

  it("limpa espaços repetidos e caracteres invisíveis de nomes e endereço", () => {
    expect(cleanText("  Av.\u200B  Paulista\n ")).toBe("Av. Paulista");
    const r = parseSellerOrder({ ...base, customer_name: "  Maria \t Silva ", address_city: "São\u00A0 Paulo", product_name: " Tênis\u200B  Runner " });
    expect(r.ok).toBe(true);
    if (r.ok !== true) return;
    expect(r.order.customer_name).toBe("Maria Silva");
    expect(r.order.address_city).toBe("São Paulo");
    expect(r.order.items[0].name).toBe("Tênis Runner");
  });

  it("guarda o preço da unidade e a descrição de cada produto e os entrega ao rastreio, ao e-mail e ao reembolso", () => {
    const { product_name: _n, product_image_url: _i, quantity: _q, ...rest } = base;
    const r = parseSellerOrder({ ...rest, items: [
      { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 2, amount_cents: 5990, description: "Tamanho M, azul" },
      { name: "Boné", image_url: "https://loja.example/b.jpg", quantity: 1 },
    ] });
    expect(r.ok).toBe(true);
    if (r.ok !== true) return;
    const order = { store_id: "s1", offer_type: "seller", items: r.order.items };
    expect(sellerItems(order)).toEqual([
      { name: "Camiseta", image_url: "https://loja.example/c.jpg", quantity: 2, amount_cents: 5990, description: "Tamanho M, azul" },
      { name: "Boné", image_url: "https://loja.example/b.jpg", quantity: 1, amount_cents: null, description: null },
    ]);
    expect(shipmentItems(order)).toEqual(["2× Camiseta — R$ 59,90 cada", "1× Boné"]);
    expect(refundItems(order)[0]).toMatchObject({ title: "Camiseta", quantity: 2, unit_amount_cents: 5990, description: "Tamanho M, azul" });
  });

  it("recusa descrição com mais de 500 caracteres", () => {
    const r = parseSellerOrder({ ...base, product_description: "a".repeat(501) });
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.invalid_fields).toContain("product_description");
  });
});

describe("endereço usado nos links de rastreio", () => {
  it("usa o endereço configurado quando é https e ignora valores de exemplo ou vazios", () => {
    expect(resolveSiteUrl("https://rastreio.exemplo.com.br/")).toBe("https://rastreio.exemplo.com.br");
    for (const bad of ["PLACEHOLDER_VALUE_TO_BE_REPLACED", "", undefined, "http://inseguro.com", "https://semponto"]) {
      expect(resolveSiteUrl(bad)).toBe("https://conxrastreiosbrasil.com");
    }
  });
});

describe("painel do administrador: envios e credenciais", () => {
  it("soma as unidades de todos os itens do pedido", async () => {
    const { itemsQuantity } = await import("@/lib/adminData");
    expect(itemsQuantity([{ name: "A", quantity: 2 }, { name: "B", quantity: 3 }])).toBe(5);
    expect(itemsQuantity(null)).toBe(0);
  });
  it("pedido entregue aparece como entregue e pedido cancelado ou reembolsado como devolvido", async () => {
    const { shipmentStatus } = await import("@/lib/adminData");
    expect(shipmentStatus({ status: "paid", delivered_at: null })).toBe("in_transit");
    expect(shipmentStatus({ status: "paid", delivered_at: "2026-12-16T12:00:00Z" })).toBe("delivered");
    expect(shipmentStatus({ status: "canceled", delivered_at: null })).toBe("returned");
    expect(shipmentStatus({ status: "refunded", delivered_at: null })).toBe("returned");
    // Reembolso depois da entrega: conta como reembolsado.
    expect(shipmentStatus({ status: "canceled", delivered_at: "2026-12-16T12:00:00Z" })).toBe("returned");
  });
  it("a mensagem para o seller leva só a chave e a documentação", async () => {
    const { credentialsMessage } = await import("@/components/admin-panel/UserCredentials");
    const text = credentialsMessage("Loja Teste", "abc123", "https://docs.exemplo.test/");
    expect(text).toContain("Chave de API: abc123");
    expect(text).not.toContain("track-ingest");
    expect(text).toContain("https://docs.exemplo.test/");
    expect(text).not.toMatch(/crédito|senha de acesso|painel/i);
  });
});
