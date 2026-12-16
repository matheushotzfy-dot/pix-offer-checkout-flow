import { describe, expect, it } from "vitest";
import { emailHeaders } from "../../supabase/functions/_shared/email-headers";

describe("Resend unsubscribe protocol", () => {
  it("does not advertise unsubscribe for purchase and tracking confirmations", () => {
    expect(emailHeaders("order-123")).toEqual({ "X-Entity-Ref-ID": "order-123" });
  });

  it("preserves manual opt-out without claiming RFC 8058 one-click for reminders", () => {
    expect(emailHeaders("pix-123", "rastreio@guardachuvavip.com")).toEqual({
      "X-Entity-Ref-ID": "pix-123",
      "List-Unsubscribe": "<mailto:rastreio@guardachuvavip.com?subject=unsubscribe>",
    });
  });

  it("rejects header injection in an unsubscribe mailbox", () => {
    expect(() => emailHeaders("pix-123", "support@example.com\r\nX-Test: injected")).toThrow();
  });
});