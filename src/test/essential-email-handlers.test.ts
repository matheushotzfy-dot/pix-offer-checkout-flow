import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { shouldNotifyAbsence, shouldNotifyTrackingStep, trackingNotificationKey } from "../../supabase/functions/_shared/tracking-email-rules";
import { REFUND_REASONS, REFUND_TERMS_VERSION, validRefundQuery } from "../../supabase/functions/_shared/refund-rules";
import { PIX_KEY_TYPES } from "../../supabase/functions/_shared/pix-key";
import { z } from "zod";

interface Result { data: unknown; error: null }
interface Query extends PromiseLike<Result> {
  select(): Query; eq(): Query; is(): Query; not(): Query; neq(): Query;
  order(): Query; range(): Query; limit(): Query; or(): Query; gte(): Query;
  update(): Query; maybeSingle(): Promise<Result>; single(): Promise<Result>;
}

async function invoke(name: string, options: { key?: string; delivered?: boolean; lastKey?: string; stage?: string; refund?: boolean } = {}) {
  const order = {
    id: "00000000-0000-4000-8000-000000000001", status: options.refund ? "canceled" : "paid",
    customer_email: "customer@example.com", customer_name: "Cliente", address_city: "São Paulo",
    address_state: "SP", amount_cents: 1000, created_at: "2026-12-17T12:00:00Z",
    is_test: false, delivered_at: options.delivered ? "2026-12-17T15:00:00Z" : null,
    tracking_status_email_key: options.lastKey ?? null,
  };
  const sent = vi.fn(async () => Response.json({ ok: true }));
  const refundSent = vi.fn(async () => true);
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "admin" } }, error: null }) },
    rpc: async (rpc: string) => ({ data: rpc === "has_role" ? true : { id: "refund-id", order_id: order.id, previous_status: "paid" }, error: null }),
    from: (table: string): Query => {
      let updating = false;
      const result = (single = false): Result => ({
        data: updating ? null : single ? order : table === "orders" ? [order] : [], error: null,
      });
      const query: Query = {
        select: () => query, eq: () => query, is: () => query, not: () => query, neq: () => query,
        order: () => query, range: () => query, limit: () => query, or: () => query, gte: () => query,
        update: () => { updating = true; return query; },
        maybeSingle: async () => result(true), single: async () => result(true),
        then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
      };
      return query;
    },
  };
  const step = { key: options.key ?? "arrival", title: "Etapa", detail: "Descrição", kind: "ok", date: new Date("2026-12-17T12:00:00Z") };
  const future = new Date(Date.now() + 86400000);
  const modules = {
    REFUND_REASONS, REFUND_TERMS_VERSION, validRefundQuery, PIX_KEY_TYPES,
    createClient: () => db, authorizeEmailRequest: async () => true, sendSiteEmail: sent,
    sendRefundEmail: refundSent, shouldNotifyAbsence, shouldNotifyTrackingStep, trackingNotificationKey,
    FROM_EMAIL: "ConX <sender@example.com>", REPLY_TO: "sender@example.com", TWILIO_ENABLED: true,
    SITE_URL: "https://example.com", emailHeaders: () => ({}),
    emailLayout: () => "<p>Pedido</p>", emailProduct: () => "", emailOrderLinks: () => ({}), escapeEmail: String,
    emailTheme: {}, getHubsForState: () => [], buildTimeline: () => [step],
    deliveryTimeline: () => [step], deliveryDateLabel: () => "17/12/2026", fmtBR: () => "17/12/2026",
    toBrasilia: (date: Date) => date,
    computeMilestones: () => ({ arrivalAtCity: new Date(0), attempt1Fail: future, attempt2Fail: future, attempt3Fail: future, refundScheduled: future }),
    wallClockInstant: (date: Date) => date.toISOString(), canIssueAbsenceRefund: () => false,
    refundDeadline: () => future.toISOString(),
  };
  // Execute the actual Deno handler with isolated adapters; no live email or data writes.
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const source = readFileSync(`${process.cwd()}/supabase/functions/${name}/index.ts`, "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const required = (path: string) => path.includes("zod") ? { z } : modules;
  new Function("require", "exports", "Deno", js)(required, {}, {
    env: { get: () => "configured" }, serve: (callback: typeof handler) => { handler = callback; },
  });
  if (!handler) throw new Error("Handler not registered");
  const body = name === "refund-request"
    ? { action: "admin_issue", order_id: order.id, reason: "Reembolso solicitado", confirmed: true }
    : { order_id: order.id, stage: options.stage ?? "arrival" };
  const response = await handler(new Request("https://example.com/function", { method: "POST", headers: { Authorization: "Bearer test" }, body: JSON.stringify(body) }));
  return { response, body: await response.json(), sent, refundSent };
}
describe("Avisos essenciais nos caminhos manuais", () => {
  it("recusa aviso de trânsito repetido em outra parada", async () => {
    const result = await invoke("tracking-status-update", { key: "hub-1", lastKey: "transit" });
    expect(result.body.skipped).toBe("event_disabled_or_already_sent");
    expect(result.sent).not.toHaveBeenCalled();
  });
  it("não envia aviso de entrega confirmada", async () => {
    const result = await invoke("tracking-status-update", { key: "delivered", delivered: true });
    expect(result.sent).not.toHaveBeenCalled();
  });
  it("não envia chegada à cidade nem por chamada manual", async () => {
    const result = await invoke("delivery-simulation-cron", { stage: "arrival" });
    expect(result.body.skipped).toBe("event_disabled");
    expect(result.sent).not.toHaveBeenCalled();
  });
  it("não transforma o preview em aviso de reembolso inexistente", async () => {
    const result = await invoke("delivery-simulation-cron", { stage: "refund" });
    expect(result.sent).not.toHaveBeenCalled();
    expect(result.refundSent).not.toHaveBeenCalled();
  });
  it("envia o aviso após a emissão administrativa real, inclusive após entrega", async () => {
    const result = await invoke("refund-request", { refund: true, delivered: true });
    expect(result.response.status).toBe(200);
    expect(result.refundSent).toHaveBeenCalledWith(expect.objectContaining({ id: "00000000-0000-4000-8000-000000000001" }), expect.objectContaining({ id: "refund-id" }));
    expect(result.body.email_sent).toBe(true);
  });
});
