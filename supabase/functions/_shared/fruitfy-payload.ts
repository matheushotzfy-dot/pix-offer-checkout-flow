// ============= Fruitfy gateway contact =============

interface FruitfyOrder {
  id: string;
  customer_name: string;
  customer_cpf: string;
  customer_phone?: string | null;
  amount_cents: number;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
}

/**
 * Invented gmail/hotmail contact per order (owner's decision, 05/12/2026; the
 * owner disabled Fruitfy's own emails). Stable per order id so retries match.
 * The buyer's real email stays in the database for the store's notifications.
 */
const DOMAINS = ["gmail.com", "hotmail.com"] as const;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function fruitfyOrderEmail(name: string, orderId: string): string {
  const parts = (name || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  const first = (parts[0] || "cliente").slice(0, 20);
  const last = parts.length > 1 ? parts[parts.length - 1].slice(0, 20) : "";
  const h = hash(orderId);
  const num = 100 + (h % 9000);
  return `${first}${num}${last}@${DOMAINS[hash(orderId + "#d") % DOMAINS.length]}`;
}

/** Only the gateway contact is replaced; never mutate the saved buyer's email. */
export function buildFruitfyPayload(order: FruitfyOrder, productId: string) {
  return {
    name: order.customer_name,
    email: fruitfyOrderEmail(order.customer_name, order.id),
    phone: order.customer_phone || "",
    cpf: order.customer_cpf,
    items: [{ id: productId, value: order.amount_cents, quantity: 1 }],
    utm: {
      utm_source: order.utm_source || undefined,
      utm_medium: order.utm_medium || undefined,
      utm_campaign: order.utm_campaign || undefined,
      utm_content: order.utm_content || undefined,
      utm_term: order.utm_term || undefined,
    },
    external_id: order.id,
  };
}
