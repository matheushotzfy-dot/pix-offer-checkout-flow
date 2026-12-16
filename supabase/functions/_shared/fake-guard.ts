// Guarda anti-clonador: bloqueia pedidos com dados obviamente falsos.
//
// Motivação: clonadores percorrem o funil (checkout -> PIX -> obrigado) usando
// dados de teste ("aaaa@a.ca", nome "aaaaa aaa", telefone 19911111191). Isso
// suja o banco, distorce as métricas do painel, gera eventos falsos para
// Meta/UTMify e revela o fluxo completo do checkout.
//
// Princípio de projeto: FALSO NEGATIVO É ACEITÁVEL, FALSO POSITIVO NÃO.
// Cada regra abaixo só dispara em padrões que um cliente real jamais produz
// (caracteres repetidos, sequências, dígitos idênticos). Nada aqui depende de
// heurística estatística ou de IP — IP nesta stack é de datacenter/proxy
// compartilhado, então bloquear por IP puniria clientes legítimos.

export interface FakeGuardInput {
  name: string;
  email: string;
  cpf: string;
  phone: string;
}

export interface FakeGuardResult {
  /** true quando o pedido deve ser recusado */
  blocked: boolean;
  /** motivo interno (log/telemetria), nunca exibido ao visitante */
  reason?: string;
}

/** Todos os caracteres iguais: "aaaa", "1111111111". */
function isSingleCharRepeat(value: string): boolean {
  return value.length >= 3 && new Set(value).size === 1;
}

/** Validação real de CPF (dois dígitos verificadores). */
function isValidCPF(digits: string): boolean {
  if (digits.length !== 11) return false;
  if (isSingleCharRepeat(digits)) return false;
  for (let round = 0; round < 2; round += 1) {
    const size = 9 + round;
    let sum = 0;
    for (let i = 0; i < size; i += 1) {
      sum += Number(digits[i]) * (size + 1 - i);
    }
    const rest = (sum * 10) % 11 % 10;
    if (rest !== Number(digits[size])) return false;
  }
  return true;
}

/**
 * Telefone brasileiro plausível: 10 ou 11 dígitos, DDD válido (11-99) e
 * corpo com pelo menos 3 dígitos distintos. "19911111191" tem DDD válido mas
 * corpo degenerado — é exatamente o padrão de teste do clonador.
 */
function isSuspiciousPhone(digits: string): boolean {
  if (digits.length < 10 || digits.length > 11) return true;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return true;
  const body = digits.slice(2);
  // Só bloqueia corpo degenerado ("111111111", "999990000"). Sequências como
  // 987654321 existem em números reais, então não entram nesta regra.
  if (new Set(body).size <= 2) return true;
  return false;
}

export function detectFakeCustomer(input: FakeGuardInput): FakeGuardResult {
  const name = (input.name ?? "").trim();
  const email = (input.email ?? "").trim().toLowerCase();
  const cpfDigits = (input.cpf ?? "").replace(/\D/g, "");
  const phoneDigits = (input.phone ?? "").replace(/\D/g, "");

  // --- Nome ---
  const nameLetters = name.replace(/[^\p{L}]/gu, "").toLowerCase();
  if (nameLetters.length < 4) return { blocked: true, reason: "name_too_short" };
  if (isSingleCharRepeat(nameLetters)) return { blocked: true, reason: "name_repeated_char" };
  // Qualquer palavra do nome com 3+ letras idênticas seguidas ("aaaaa aaa").
  if (/(\p{L})\1{2,}/u.test(nameLetters)) return { blocked: true, reason: "name_char_run" };

  // --- E-mail ---
  const at = email.indexOf("@");
  if (at < 1 || !email.slice(at + 1).includes(".")) {
    return { blocked: true, reason: "email_malformed" };
  }
  const local = email.slice(0, at);
  const localAlnum = local.replace(/[^a-z0-9]/g, "");
  if (isSingleCharRepeat(localAlnum)) return { blocked: true, reason: "email_repeated_char" };
  if (/^(test|teste|asdf|qwer|abcd|xxx+)/.test(localAlnum)) {
    return { blocked: true, reason: "email_test_pattern" };
  }

  // --- CPF ---
  if (!isValidCPF(cpfDigits)) return { blocked: true, reason: "cpf_invalid" };

  // --- Telefone ---
  if (isSuspiciousPhone(phoneDigits)) return { blocked: true, reason: "phone_suspicious" };

  return { blocked: false };
}
