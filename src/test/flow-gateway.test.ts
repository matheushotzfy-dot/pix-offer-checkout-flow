import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { flowStatus } from "../../supabase/functions/_shared/flow";

describe("Flow gateway", () => {
  it("only COMPLETED confirms a payment", () => {
    expect(flowStatus("COMPLETED")).toBe("COMPLETED");
    expect(flowStatus("completed")).toBe("COMPLETED");
    expect(flowStatus("PENDING")).toBe("PENDING");
    expect(flowStatus("PAID")).toBe("PENDING");
    expect(flowStatus(undefined)).toBe("PENDING");
  });

  it("refunds and chargebacks map to refunded, failures to failed", () => {
    expect(flowStatus("REFUNDED")).toBe("REFUNDED");
    expect(flowStatus("CHARGED_BACK")).toBe("REFUNDED");
    expect(flowStatus("FAILED")).toBe("FAILED");
  });

  it("the webhook takes status and amount from Flow's API, never from the request body", () => {
    const source = readFileSync("supabase/functions/flow-webhook/index.ts", "utf8");
    expect(source).toContain("fetchFlowTransaction(keys, { id: txId })");
    expect(source).toContain("flowStatus(tx.data.status)");
    expect(source).not.toContain("flowStatus(body");
  });
});
