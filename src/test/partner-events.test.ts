import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const envVars: Record<string, string> = {};
vi.hoisted(() => { (globalThis as { Deno?: unknown }).Deno = { env: { get: (k: string) => (globalThis as any).__env?.[k] } }; });
(globalThis as any).__env = envVars;

import { buildTrackingCreatedEvent, deliverPartnerEvent, partnerHeaders, retryDelayMs, TRACKING_CREATED } from "../../supabase/functions/_shared/partner-events";

const order = {
  id: "977dd5be-b48f-4ac1-a294-efbb100a3b14", store_id: "s1", external_reference: "PED-1", created_at: "2026-12-17T10:00:00Z",
  amount_cents: 38980, customer_name: "Maria Silva", customer_email: "maria@exemplo.com", customer_phone: "11999998888", customer_cpf: "52998224725",
  cep: "01310100", address_street: "Av. Paulista", address_number: "1000", address_complement: null, address_neighborhood: "Bela Vista", address_city: "São Paulo", address_state: "SP",
  items: [
    { name: "Tênis Runner Pro", image_url: "https://loja.example/t.jpg", quantity: 1, amount_cents: 29990, description: "38 azul" },
    { name: "Meia", image_url: "https://loja.example/m.jpg", quantity: 2, amount_cents: 4495, description: null },
  ],
};
const store = { id: "s1", name: "Loja X", contact_name: "Fulano", contact_email: "fulano@loja.com", phone: "11988887777" };

afterEach(() => { for (const k of Object.keys(envVars)) delete envVars[k]; vi.restoreAllMocks(); });

describe("evento rastreio.criado para o split", () => {
  it("leva seller, cobrança de R$ 1, rastreio, cliente e produtos", () => {
    const e = buildTrackingCreatedEvent(order, store, new Date("2026-12-17T10:00:01Z"));
    expect(e.event).toBe(TRACKING_CREATED);
    expect(e.event_id).toBe(order.id);
    expect(e.seller).toMatchObject({ conx_id: "s1", nome: "Loja X", email: "fulano@loja.com" });
    expect(e.cobranca).toEqual({ valor_centavos: 100, moeda: "BRL", descricao: "Rastreio ConX 977DD5BE" });
    expect(e.rastreio.codigo).toBe("977DD5BE");
    expect(e.rastreio.url).toMatch(/\/rastreio\/977DD5BE$/);
    expect(e.cliente).toMatchObject({ nome: "Maria Silva", cpf: "52998224725", endereco: { uf: "SP", cidade: "São Paulo" } });
    expect(e.produtos).toEqual([
      { nome: "Tênis Runner Pro", descricao: "38 azul", quantidade: 1, valor_unitario_centavos: 29990, valor_total_centavos: 29990, foto_url: "https://loja.example/t.jpg" },
      { nome: "Meia", descricao: null, quantidade: 2, valor_unitario_centavos: 4495, valor_total_centavos: 8990, foto_url: "https://loja.example/m.jpg" },
    ]);
    expect(e.pedido).toEqual({ valor_total_centavos: 38980, quantidade_itens: 3 });
  });

  it("produto único sem preço por item usa o total do pedido", () => {
    const e = buildTrackingCreatedEvent({ ...order, amount_cents: 5998, items: [{ name: "Gel", image_url: "https://x.example/g.jpg", quantity: 2 }] }, store);
    expect(e.produtos[0]).toMatchObject({ quantidade: 2, valor_unitario_centavos: 2999, valor_total_centavos: 5998 });
  });

  it("assina com HMAC do timestamp + corpo e manda o token quando configurados", async () => {
    envVars.PARTNER_WEBHOOK_SECRET = "segredo";
    envVars.PARTNER_WEBHOOK_TOKEN = "tok";
    const h = await partnerHeaders("rastreio.criado", "abc", '{"a":1}', 1700000000);
    expect(h["X-ConX-Signature"]).toBe(`sha256=${createHmac("sha256", "segredo").update('1700000000.{"a":1}').digest("hex")}`);
    expect(h.Authorization).toBe("Bearer tok");
    expect(h["X-ConX-Event-Id"]).toBe("abc");
  });

  it("sem segredo não envia assinatura", async () => {
    const h = await partnerHeaders("rastreio.criado", "abc", "{}", 1);
    expect(h["X-ConX-Signature"]).toBeUndefined();
    expect(h.Authorization).toBeUndefined();
  });

  it("espera cresce até 6 horas", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(4)).toBe(8 * 60_000);
    expect(retryDelayMs(20)).toBe(360 * 60_000);
  });
});

describe("envio do evento", () => {
  const row = { id: "e1", event: "rastreio.criado", order_id: order.id, payload: { a: 1 }, attempts: 0 };
  const fakeDb = () => {
    const updates: unknown[] = [];
    return { updates, from: () => ({ update: (v: unknown) => { updates.push(v); return { eq: async () => ({}) }; } }) };
  };

  it("sem URL configurada não envia", async () => {
    const db = fakeDb();
    expect(await deliverPartnerEvent(db, row)).toBe("skipped");
    expect(db.updates).toHaveLength(0);
  });

  it("marca enviado no 2xx", async () => {
    envVars.PARTNER_WEBHOOK_URL = "https://parceiro.example/hook";
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok", { status: 200 }));
    const db = fakeDb();
    expect(await deliverPartnerEvent(db, row)).toBe("sent");
    expect(f).toHaveBeenCalledWith("https://parceiro.example/hook", expect.objectContaining({ method: "POST", body: '{"a":1}' }));
    expect(db.updates[0]).toMatchObject({ status: "sent", attempts: 1, last_http_status: 200 });
  });

  it("erro fica pendente para nova tentativa e desiste após o limite", async () => {
    envVars.PARTNER_WEBHOOK_URL = "https://parceiro.example/hook";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("fora", { status: 500 }));
    const db = fakeDb();
    expect(await deliverPartnerEvent(db, row)).toBe("pending");
    expect(db.updates[0]).toMatchObject({ status: "pending", attempts: 1, last_error: "HTTP 500: fora" });
    expect(await deliverPartnerEvent(db, { ...row, attempts: 39 })).toBe("failed");
  });
});
