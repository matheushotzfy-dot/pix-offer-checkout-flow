// Valor líquido enviado ao Meta (ROI real, não ROAS bruto).
// Taxa do gateway: 5% do valor + R$ 1,69 fixo por venda aprovada.
export const GATEWAY_FEE_PERCENT = 0.05;
export const GATEWAY_FEE_FIXED_BRL = 1.69;

/** Converte centavos brutos no valor líquido em BRL (nunca negativo). */
export function netValueFromCents(amountCents: number): number {
  const gross = (Number(amountCents) || 0) / 100;
  const net = gross * (1 - GATEWAY_FEE_PERCENT) - GATEWAY_FEE_FIXED_BRL;
  return Number(Math.max(0, net).toFixed(2));
}

/** Valor líquido unitário (líquido total dividido pela quantidade). */
export function netUnitPriceFromCents(amountCents: number, quantity: number): number {
  const qty = Math.max(1, Number(quantity) || 1);
  return Number((netValueFromCents(amountCents) / qty).toFixed(2));
}
