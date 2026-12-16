interface PurchaseTokenStorage { getItem(key: string): string | null }

/** Stored tokens are conveniences only; the server always verifies ownership. */
export function savedPurchaseToken(orderId: string, stores: PurchaseTokenStorage[]): string {
  for (const store of stores) {
    try {
      const token = store.getItem(`order_token:${orderId}`);
      if (token && token.length >= 20 && token.length <= 200) return token;
    } catch { /* Private browsing can make storage unavailable. */ }
  }
  return "";
}

export function purchaseLinkToken(link: string, orderId: string): string {
  try {
    const url = new URL(link.trim());
    const match = url.pathname.match(/^\/(?:pix|obrigado|reembolso)\/([a-f\d-]+)\/?$/i);
    const code = match?.[1]?.toLowerCase();
    const token = url.searchParams.get("t") ?? "";
    if (url.protocol !== "https:" || !code || ![orderId.toLowerCase(), orderId.slice(0, 8).toLowerCase()].includes(code)) return "";
    return token.length >= 20 && token.length <= 200 ? token : "";
  } catch { return ""; }
}

export function browserPurchaseToken(orderId: string): string {
  const stores: PurchaseTokenStorage[] = [];
  try { stores.push(window.sessionStorage); } catch { /* Storage denied. */ }
  try { stores.push(window.localStorage); } catch { /* Storage denied. */ }
  return savedPurchaseToken(orderId, stores);
}