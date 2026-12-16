// Espelho do cálculo usado no backend (supabase/functions/_shared/net-value.ts).
// O Meta recebe SEMPRE o valor líquido (bruto − 5% − R$ 1,69) para que o ROAS
// do gerenciador reflita o ROI real da operação.
export const GATEWAY_FEE_PERCENT = 0.05;
export const GATEWAY_FEE_FIXED_BRL = 1.69;

/** Converte centavos brutos no valor líquido em BRL (nunca negativo). */
export function netValueFromCents(amountCents: number): number {
  const gross = (Number(amountCents) || 0) / 100;
  const net = gross * (1 - GATEWAY_FEE_PERCENT) - GATEWAY_FEE_FIXED_BRL;
  return Number(Math.max(0, net).toFixed(2));
}
