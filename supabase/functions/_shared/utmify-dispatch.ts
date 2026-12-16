// Idempotência dos envios para a UTMify.
//
// Problema que isto resolve: webhooks de gateway chegam várias vezes (retries,
// `attempt: 2`, entregas simultâneas). O guard antigo era "lê a coluna → envia →
// grava a coluna", o que permite duas execuções concorrentes lerem `null` e
// postarem a mesma venda duas vezes. Aqui a reserva é atômica: quem conseguir
// gravar a coluna (ou inserir a chave) é o único que envia.

// deno-lint-ignore no-explicit-any
type Db = any;

/**
 * Reserva o envio de "paid" de um pedido. Retorna true apenas para a primeira
 * chamada — as demais devem pular o POST na UTMify.
 */
export async function claimUtmifyPaid(supabase: Db, orderId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("orders")
    .update({ utmify_purchase_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("utmify_purchase_sent_at", null)
    .select("id");
  if (error) {
    console.error("claimUtmifyPaid error", error.message);
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

/** Libera a reserva quando o POST falhou, para permitir nova tentativa depois. */
export async function releaseUtmifyPaid(supabase: Db, orderId: string): Promise<void> {
  await supabase.from("orders").update({ utmify_purchase_sent_at: null }).eq("id", orderId);
}

/**
 * Reserva genérica por chave (usada em eventos sem pedido local, ex.: refund de
 * pedido não encontrado). Retorna true só na primeira vez que a chave aparece.
 */
export async function claimUtmifyKey(supabase: Db, key: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("utmify_dispatch")
    .insert({ key })
    .select("key");
  if (error) {
    // 23505 = unique violation → já enviado antes.
    console.log("claimUtmifyKey skipped", { key, code: error.code });
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

/**
 * Reserva atômica do Purchase da Meta CAPI. O guard antigo ("lê a coluna →
 * envia → grava") permitia que dois webhooks concorrentes (retry do gateway,
 * entrega dupla) lessem `null` ao mesmo tempo e disparassem dois Purchase para
 * o mesmo pedido. Aqui só quem consegue gravar a coluna envia.
 */
export async function claimPurchaseEvent(supabase: Db, orderId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("orders")
    .update({ purchase_event_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("purchase_event_sent_at", null)
    .select("id");
  if (error) {
    console.error("claimPurchaseEvent error", error.message);
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

/** Libera a reserva do Purchase quando o POST falhou (permite nova tentativa). */
export async function releasePurchaseEvent(supabase: Db, orderId: string): Promise<void> {
  await supabase.from("orders").update({ purchase_event_sent_at: null }).eq("id", orderId);
}
