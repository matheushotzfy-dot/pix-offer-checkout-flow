// Validação e mascaramento da chave PIX informada pelo cliente para receber o reembolso.
// Sem dependências: o site reexporta este módulo e os testes o importam direto.
export const PIX_KEY_TYPES = ["cpf", "cnpj", "email", "phone", "random"] as const;
export type PixKeyType = (typeof PIX_KEY_TYPES)[number];
export const PIX_KEY_LABELS: Record<PixKeyType, string> = { cpf: "CPF", cnpj: "CNPJ", email: "E-mail", phone: "Celular", random: "Chave aleatória" };

const digitsOf = (value: string) => value.replace(/\D/g, "");

export function validCpf(value: string): boolean {
  const d = digitsOf(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(d[len]);
  };
  return check(9) && check(10);
}

export function validCnpj(value: string): boolean {
  const d = digitsOf(value);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const check = (len: number) => {
    let sum = 0, weight = len - 7;
    for (let i = 0; i < len; i++) { sum += Number(d[i]) * weight; weight = weight === 2 ? 9 : weight - 1; }
    const rest = sum % 11;
    return (rest < 2 ? 0 : 11 - rest) === Number(d[len]);
  };
  return check(12) && check(13);
}

/** Devolve a chave no formato que o banco aceita, ou null quando ela não é válida para o tipo. */
export function normalizePixKey(type: string, raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f\u200b-\u200d\ufeff]/g, "").trim();
  if (!value || value.length > 140) return null;
  if (type === "cpf") return validCpf(value) && /^[\d.\-\s]+$/.test(value) ? digitsOf(value) : null;
  if (type === "cnpj") return validCnpj(value) && /^[\d.\-/\s]+$/.test(value) ? digitsOf(value) : null;
  if (type === "email") {
    const email = value.toLowerCase();
    return email.length <= 77 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null;
  }
  if (type === "phone") {
    if (!/^[\d+()\-\s]+$/.test(value)) return null;
    let d = digitsOf(value);
    if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
    // DDD válido (11 a 99) e celular com 9 na frente.
    return /^[1-9][1-9]9\d{8}$/.test(d) ? `+55${d}` : null;
  }
  if (type === "random") {
    const key = value.toLowerCase();
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key) ? key : null;
  }
  return null;
}

/** Versão parcial da chave para a página pública; nunca revela a chave inteira. */
export function maskPixKey(type: string | null | undefined, key: string | null | undefined): string | null {
  if (!type || !key) return null;
  if (type === "cpf") return `***.${key.slice(3, 6)}.${key.slice(6, 9)}-**`;
  if (type === "cnpj") return `**.${key.slice(2, 5)}.***/****-${key.slice(12)}`;
  if (type === "email") {
    const [user, domain] = key.split("@");
    return `${user.slice(0, 2)}${"*".repeat(Math.max(user.length - 2, 3))}@${domain}`;
  }
  if (type === "phone") return `(${key.slice(3, 5)}) *****-${key.slice(-4)}`;
  return `${key.slice(0, 4)}****-****-****-****-********${key.slice(-4)}`;
}
