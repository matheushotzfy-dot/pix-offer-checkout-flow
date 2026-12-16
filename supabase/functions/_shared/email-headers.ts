/** RFC 8058 one-click requires a real HTTPS POST unsubscribe endpoint.
 * Order emails are transactional; payment reminders retain manual opt-out.
 * Never advertise the tracking page or a mailto as a one-click endpoint.
 */
export function emailHeaders(
  reference: string,
  manualOptOut?: string,
): Record<string, string> {
  const headers: Record<string, string> = { "X-Entity-Ref-ID": reference };
  if (manualOptOut) {
    if (!/^[^\s<>@?]+@[^\s<>@?]+\.[^\s<>@?]+$/.test(manualOptOut)) {
      throw new Error("Invalid unsubscribe mailbox");
    }
    headers["List-Unsubscribe"] = `<mailto:${manualOptOut}?subject=unsubscribe>`;
  }
  return headers;
}