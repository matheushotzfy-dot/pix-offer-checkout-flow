/** Pacotes de créditos do SaaS de rastreio (1 requisição de rastreio = 1 crédito). */
export interface CreditPlan {
  key: string;
  credits: number;
  amountCents: number;
  label: string;
  highlight?: boolean;
}

export const CREDIT_PLANS: CreditPlan[] = [
  { key: "p50", credits: 50, amountCents: 6500, label: "50 requisições" },
  { key: "p100", credits: 100, amountCents: 11500, label: "100 requisições" },
  { key: "p500", credits: 500, amountCents: 45000, label: "500 requisições", highlight: true },
  { key: "p1000", credits: 1000, amountCents: 85000, label: "1.000 requisições" },
];

export const CUSTOM_RATE_CENTS = 75; // R$ 0,75 por requisição
export const CUSTOM_MIN_CREDITS = 1001;

export const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
