// Pedido de teste: criado com `?test=1` no site (ou por e-mail de teste conhecido).
//
// Regra única do projeto: pedido de teste NUNCA vai para a UTMify — nem como
// venda pendente, nem paga, nem reembolso — para não sujar a atribuição das
// campanhas. Todo ponto que faz POST na UTMify chama `skipUtmify(order)` antes.

export interface TestOrderLike {
  is_test?: boolean | null;
  customer_email?: string | null;
}

/** Padrões de e-mail usados nos nossos próprios testes. */
const TEST_EMAIL_PATTERNS = [/(^|[.+_-])teste?\d*[.+_-]/i, /@(example|test)\.com$/i, /\+teste?@/i];

export function isTestOrder(order?: TestOrderLike | null): boolean {
  if (!order) return false;
  if (order.is_test === true) return true;
  const email = (order.customer_email || "").trim().toLowerCase();
  if (!email) return false;
  return TEST_EMAIL_PATTERNS.some((re) => re.test(email));
}

/** `true` quando o envio à UTMify deve ser pulado. */
export function skipUtmify(order?: TestOrderLike | null): boolean {
  const skip = isTestOrder(order);
  if (skip) console.log("UTMify skipped (pedido de teste)", { order_id: (order as { id?: string } | null)?.id ?? null });
  return skip;
}
