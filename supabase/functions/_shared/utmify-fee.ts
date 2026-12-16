// Taxa da gateway usada nos envios para a UTMify.
// Regra do negócio: 5% do valor total (produto + frete) + R$ 1,69 fixo por venda.
// A UTMify precisa receber o valor BRUTO em `totalPriceInCents`, a taxa em
// `gatewayFeeInCents` e o líquido (bruto − taxa) em `userCommissionInCents`.
export const UTMIFY_FEE_PERCENT = 0.05;
export const UTMIFY_FEE_FIXED_CENTS = 169;

export interface UtmifyCommission {
  totalPriceInCents: number;
  gatewayFeeInCents: number;
  userCommissionInCents: number;
}

/** Monta o bloco `commission` da UTMify a partir do valor bruto em centavos. */
export function utmifyCommission(amountCents: number): UtmifyCommission {
  const gross = Math.max(0, Math.round(Number(amountCents) || 0));
  const fee = Math.min(gross, Math.round(gross * UTMIFY_FEE_PERCENT) + UTMIFY_FEE_FIXED_CENTS);
  return {
    totalPriceInCents: gross,
    gatewayFeeInCents: fee,
    userCommissionInCents: gross - fee,
  };
}
