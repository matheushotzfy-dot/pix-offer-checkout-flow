/**
 * Modo teste do funil.
 *
 * Ativado com `?test=1` em qualquer página (fica válido para toda a sessão).
 * Um pedido criado em modo teste:
 *  - nasce com `is_test = true` no banco;
 *  - NUNCA é enviado para a UTMify (nem pendente, nem pago, nem reembolso);
 *  - só vai para o Meta se existir um `test_event_code` configurado, para não
 *    contaminar o aprendizado do pixel real.
 */
const KEY = "__funnel_test_mode__";

export function isTestMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get("test");
    if (param === "1" || param === "true") {
      sessionStorage.setItem(KEY, "1");
      return true;
    }
    if (param === "0" || param === "false") {
      sessionStorage.removeItem(KEY);
      return false;
    }
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
