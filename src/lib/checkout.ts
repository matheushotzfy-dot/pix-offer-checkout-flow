import { z } from "zod";
import { normalizeBrazilState } from "../../supabase/functions/_shared/brazil-state";

const onlyDigits = (s?: string | null) => (s ?? "").replace(/\D/g, "");

// Real CPF validation with checksum
export const isValidCPF = (raw: string): boolean => {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // all same digit

  const calc = (slice: number) => {
    let sum = 0;
    for (let i = 0; i < slice; i++) {
      sum += parseInt(cpf[i], 10) * (slice + 1 - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return calc(9) === parseInt(cpf[9], 10) && calc(10) === parseInt(cpf[10], 10);
};

export const checkoutSchema = z.object({
  customer_name: z.string().trim().min(2, "Informe seu nome completo").max(100),
  customer_email: z.string().trim().email("E-mail inválido").max(255),
  customer_cpf: z.string().refine((v) => isValidCPF(v), "CPF inválido"),
  customer_phone: z.string().refine((v) => onlyDigits(v).length >= 10, "Telefone inválido"),
  // CEP nunca bloqueia o checkout: bases públicas falham com CEPs novos/rurais
  // e isso era o maior ponto de abandono. Aceitamos o que a pessoa digitar e o
  // endereço é conferido depois pela logística.
  cep: z.string().trim().max(20).optional().or(z.literal("")),
  address_street: z.string().trim().min(2, "Informe a rua").max(150),
  // Número nunca bloqueia: quem mora em casa sem número (ou não lembra) seguia
  // travado aqui. Vazio vira "S/N" no pedido.
  address_number: z.string().trim().max(15).optional().or(z.literal("")),
  address_complement: z.string().trim().max(80).optional().or(z.literal("")),
  address_neighborhood: z.string().trim().min(2, "Informe o bairro").max(80),
  address_city: z.string().trim().min(2, "Informe a cidade").max(80),
  // UF is helpful for delivery, but must not block a customer from buying.
  address_state: z.string().optional().transform(normalizeBrazilState),
  shipping_method: z.enum(["pac", "sedex"], { required_error: "Escolha o frete" }),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;

export type ShippingMethod = "pac" | "sedex";

export interface ShippingOption {
  id: ShippingMethod;
  label: string;
  carrier: string;
  eta: string;
  priceCents: number;
}

export const SHIPPING_OPTIONS: ShippingOption[] = [
  { id: "pac",   label: "PAC",   carrier: "Correios", eta: "5–10 dias úteis", priceCents: 399 },
  { id: "sedex", label: "SEDEX", carrier: "Correios", eta: "1–3 dias úteis",  priceCents: 1290 },
];

export const getShipping = (id: ShippingMethod): ShippingOption =>
  SHIPPING_OPTIONS.find((s) => s.id === id) ?? SHIPPING_OPTIONS[0];

export const maskCPF = (v: string) =>
  onlyDigits(v).slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");

export const maskPhone = (v: string) => {
  const raw = onlyDigits(v);
  const national = (raw.length === 12 || raw.length === 13) && raw.startsWith("55") ? raw.slice(2) : raw;
  const d = national.slice(0, 11);
  if (d.length <= 10) {
    return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  }
  return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
};

export const maskCEP = (v: string) =>
  onlyDigits(v).slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2");

export const cleanDigits = onlyDigits;

// Common email domains for autocomplete suggestions
export const EMAIL_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com.br",
  "yahoo.com",
  "icloud.com",
  "live.com",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
];
