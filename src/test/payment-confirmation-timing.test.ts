import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import ts from "typescript";

interface QueryResult {
  data: Record<string, unknown> | null;
  error: { message: string } | null;
}
interface Query {
  select: () => Query;
  eq: () => Query;
  update: (value: Record<string, unknown>) => Query;
  maybeSingle: () => Promise<QueryResult>;
  then: (resolve: (value: QueryResult) => unknown) => Promise<unknown>;
}

const gateways = ["fruitfy", "veopag", "venopag", "hotzfy"] as const;
type Gateway = typeof gateways[number];
const order = {
  id: "00000000-0000-4000-8000-000000000001", status: "waiting_payment",
  customer_email: "buyer@example.com", customer_name: "Cliente Teste",
  amount_cents: 1999, quantity: 1, created_at: "2026-12-07T03:00:00Z",
};

function payload(gateway: Gateway, paid: boolean): Record<string, unknown> {
  switch (gateway) {
    case "fruitfy": return { event: paid ? "order_paid" : "order_generated", order: { id: "provider-test", status: paid ? "paid" : "pending", total_paid_amount: paid ? 1999 : 0 } };
    case "veopag": return { external_id: order.id, status: paid ? "COMPLETED" : "PENDING" };
    case "venopag": return { request_number: "provider-test", status: paid ? "confirmed" : "pending" };
    case "hotzfy": return { event: paid ? "payment.completed" : "payment.pending", data: { external_id: order.id, status: paid ? "completed" : "pending" } };
  }
}

async function invoke(gateway: Gateway, options: { paid?: boolean; emailStatus?: number; updateFails?: boolean } = {}) {
  const actions: string[] = [];
  const errors = vi.fn();
  const client = {
    from: (table: string): Query => {
      let updating = false;
      const result = (): QueryResult => ({
        data: table === "configurations" ? null : order,
        error: updating && options.updateFails ? { message: "persistence failed" } : null,
      });
      const query: Query = {
        select: () => query, eq: () => query,
        update: () => { updating = true; actions.push("persist"); return query; },
        maybeSingle: async () => result(),
        then: async (resolve) => resolve(result()),
      };
      return query;
    },
  };
  let handler: ((request: Request) => Promise<Response>) | undefined;
  const background: Promise<unknown>[] = [];
  const fetchMock = vi.fn(async (url: string) => {
    const kind = url.includes("send-order-email") ? "email" : url.includes("meta-capi") ? "capi" : "utmify";
    actions.push(kind);
    return Response.json({ ok: kind !== "email" || options.emailStatus !== 502 }, { status: kind === "email" ? options.emailStatus ?? 200 : 200 });
  });
  const modules = {
    createClient: () => client,
    utmifyDate: () => "2026-12-07 03:00:00", utmifyProductName: () => "Produto teste",
    netValueFromCents: () => 17.3, buildPurchaseCustomData: () => ({}),
    utmifyCommission: () => ({}), utmifyTracking: () => ({}), skipUtmify: () => false,
    claimPurchaseEvent: async () => true, claimUtmifyPaid: async () => true,
    claimUtmifyKey: async () => true, releasePurchaseEvent: async () => undefined,
    releaseUtmifyPaid: async () => undefined, legacyStoreClosed: () => null,
    postUtmify: async (_token: string, body: Record<string, unknown>) =>
      fetchMock("https://api.utmify.com.br/api-credentials/orders"),
  };
  const source = readFileSync(`${process.cwd()}/supabase/functions/${gateway}-webhook/index.ts`, "utf8");
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const execute = new Function("require", "exports", "Deno", "fetch", "console", "globalThis", "AbortSignal", javascript);
  execute(() => modules, {}, {
    env: { get: (key: string) => key === "UTMIFY_API_TOKEN" ? "test-token" : key === "STORE_CHECKOUT_OPEN" ? "1" : key === "SUPABASE_URL" ? "https://backend.example.com" : undefined },
    serve: (callback: typeof handler) => { handler = callback; },
  }, fetchMock, { log: vi.fn(), warn: vi.fn(), error: errors }, { EdgeRuntime: { waitUntil: (task: Promise<unknown>) => background.push(task) } }, { timeout: () => undefined });
  if (!handler) throw new Error("Webhook handler not registered");
  const response = await handler(new Request("https://backend.example.com/webhook", { method: "POST", body: JSON.stringify(payload(gateway, options.paid ?? true)) }));
  await Promise.all(background);
  return { actions, errors, response };
}

describe.each(gateways)("Confirmação imediata — %s", (gateway) => {
  it("envia após persistir o pagamento e antes de Meta/UTMify", async () => {
    const { actions } = await invoke(gateway);
    expect(actions.slice(0, 2)).toEqual(["persist", "email"]);
    expect(actions).toContain("utmify");
  });
  it("não confirma PIX que ainda não foi pago", async () => {
    expect((await invoke(gateway, { paid: false })).actions).not.toContain("email");
  });
  it("registra rejeição do envio sem desfazer o pagamento", async () => {
    const { response, errors } = await invoke(gateway, { emailStatus: 502 });
    expect(response.status).toBe(200);
    expect(errors).toHaveBeenCalledWith("send-order-email failed", { order_id: order.id, status: 502 });
  });
  it("não confirma quando o pagamento não pôde ser salvo", async () => {
    const { response, actions } = await invoke(gateway, { updateFails: true });
    expect(response.status).toBe(500);
    expect(actions).not.toContain("email");
  });
});