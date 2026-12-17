// Validação e normalização do pedido enviado por um vendedor (checkout externo).
// Módulo puro (sem dependências) para ser usado pela função de recebimento e
// pelos testes do site. A entrada nunca é confiável.

export interface SellerItem {
  name: string;
  image_url: string;
  quantity: number;
  amount_cents: number | null;
  description: string | null;
}

export interface SellerOrder {
  external_reference: string | null;
  items: SellerItem[];
  amount_cents: number;
  customer_name: string;
  customer_cpf: string;
  customer_email: string;
  customer_phone: string;
  cep: string;
  address_street: string;
  address_number: string;
  address_complement: string | null;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
}

export type SellerOrderResult =
  | { ok: true; order: SellerOrder }
  | { ok: false; message: string; invalid_fields: string[] };

export const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
export const MAX_ITEMS = 20;

const LABELS: Record<string, string> = {
  client_reference_id: "Número do pedido", items: "Produtos", product_name: "Nome do produto",
  product_description: "Descrição", product_image_url: "Foto do produto", quantity: "Quantidade",
  amount_cents: "Valor", customer_name: "Nome do cliente", customer_cpf: "CPF", customer_email: "E-mail",
  customer_phone: "Telefone", cep: "CEP", address_street: "Rua", address_number: "Número",
  address_complement: "Complemento", address_neighborhood: "Bairro", address_city: "Cidade",
  address_state: "Estado (UF)",
};

/** Faixas de CEP (5 primeiros dígitos) de cada UF, conforme a divisão postal dos Correios. */
const CEP_RANGES: Record<string, Array<[number, number]>> = {
  SP: [[1000, 19999]], RJ: [[20000, 28999]], ES: [[29000, 29999]], MG: [[30000, 39999]], BA: [[40000, 48999]],
  SE: [[49000, 49999]], PE: [[50000, 56999]], AL: [[57000, 57999]], PB: [[58000, 58999]], RN: [[59000, 59999]],
  CE: [[60000, 63999]], PI: [[64000, 64999]], MA: [[65000, 65999]], PA: [[66000, 68899]], AP: [[68900, 68999]],
  AM: [[69000, 69299], [69400, 69899]], RR: [[69300, 69399]], AC: [[69900, 69999]],
  DF: [[70000, 72799], [73000, 73699]], GO: [[72800, 72999], [73700, 76799]], RO: [[76800, 76999]],
  TO: [[77000, 77999]], MT: [[78000, 78899]], MS: [[79000, 79999]], PR: [[80000, 87999]], SC: [[88000, 89999]],
  RS: [[90000, 99999]],
};

/** UF a que o CEP pertence, ou null quando o CEP não cai em nenhuma faixa. */
export function ufForCep(cep: string): string | null {
  if (!/^\d{8}$/.test(cep)) return null;
  const prefix = Number(cep.slice(0, 5));
  for (const [uf, ranges] of Object.entries(CEP_RANGES)) {
    if (ranges.some(([from, to]) => prefix >= from && prefix <= to)) return uf;
  }
  return null;
}

/** Remove caracteres invisíveis e de controle e une espaços repetidos. */
export function cleanText(v: string): string {
  return v.normalize("NFC").replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202F\u2060\uFEFF]/g, " ").replace(/\s+/g, " ").trim();
}

const digits = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\D/g, "") : "");

export function validCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += Number(cpf[i]) * (len + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

/** Só fotos em https: a página de rastreio é https e não exibe imagem http. */
export function validImageUrl(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s || s.length > 1000 || !/^https:\/\//i.test(s)) return false;
  try { return new URL(s).protocol === "https:"; } catch { return false; }
}

function int(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isSafeInteger(n) ? n : null;
}

export function parseSellerOrder(input: unknown): SellerOrderResult {
  const problems: Array<[field: string, why: string]> = [];
  const body = (input !== null && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, unknown>;

  const text = (key: string, max: number, required = true): string | null => {
    const raw = body[key];
    if (raw === undefined || raw === null || raw === "") {
      if (required) problems.push([key, "ausente"]);
      return null;
    }
    if (typeof raw !== "string" && typeof raw !== "number") { problems.push([key, "inválido (texto esperado)"]); return null; }
    const s = cleanText(String(raw));
    if (!s) { if (required) problems.push([key, "ausente"]); return null; }
    if (s.length > max) { problems.push([key, `inválido (máx. ${max} caracteres)`]); return null; }
    return s;
  };

  const reference = text("client_reference_id", 120, false) ?? (typeof body.external_reference === "string" && body.external_reference.trim().length <= 120 ? body.external_reference.trim() || null : null);

  // Produtos: lista `items` ou os campos de produto único.
  const items: SellerItem[] = [];
  const pushItem = (src: Record<string, unknown>, prefix: string, keys: { name: string; image: string; qty: string; desc: string }) => {
    const name = typeof src[keys.name] === "string" ? cleanText(src[keys.name] as string) : "";
    if (!name) problems.push([`${prefix}${keys.name}`, "ausente"]);
    else if (name.length > 120) problems.push([`${prefix}${keys.name}`, "inválido (máx. 120 caracteres)"]);
    if (!validImageUrl(src[keys.image])) problems.push([`${prefix}${keys.image}`, src[keys.image] ? "inválido (URL pública https://)" : "ausente"]);
    const qty = int(src[keys.qty]);
    if (qty === null || qty < 1 || qty > 999) problems.push([`${prefix}${keys.qty}`, src[keys.qty] === undefined ? "ausente" : "inválido (1 a 999)"]);
    const descRaw = src[keys.desc];
    const desc = typeof descRaw === "string" ? cleanText(descRaw) : "";
    if (desc.length > 500) problems.push([`${prefix}${keys.desc}`, "inválido (máx. 500 caracteres)"]);
    const itemAmount = src.amount_cents === undefined || src.amount_cents === null || prefix === "" ? null : int(src.amount_cents);
    if (prefix !== "" && src.amount_cents !== undefined && src.amount_cents !== null && (itemAmount === null || itemAmount < 0 || itemAmount > 100_000_000)) {
      problems.push([`${prefix}amount_cents`, "inválido (centavos, inteiro)"]);
    }
    items.push({
      name: name.slice(0, 120),
      image_url: typeof src[keys.image] === "string" ? (src[keys.image] as string).trim() : "",
      quantity: qty ?? 1,
      amount_cents: itemAmount,
      description: desc ? desc.slice(0, 500) : null,
    });
  };

  if (body.items !== undefined && body.items !== null) {
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_ITEMS) {
      problems.push(["items", `inválido (lista com 1 a ${MAX_ITEMS} produtos)`]);
    } else {
      body.items.forEach((raw, i) => {
        if (raw === null || typeof raw !== "object" || Array.isArray(raw)) { problems.push([`items.${i}`, "inválido (objeto esperado)"]); return; }
        pushItem(raw as Record<string, unknown>, `items.${i}.`, { name: "name", image: "image_url", qty: "quantity", desc: "description" });
      });
    }
  } else {
    pushItem(body, "", { name: "product_name", image: "product_image_url", qty: "quantity", desc: "product_description" });
  }

  const amount = int(body.amount_cents);
  if (amount === null || amount < 1 || amount > 100_000_000) problems.push(["amount_cents", body.amount_cents === undefined ? "ausente" : "inválido (centavos, inteiro, mínimo 1)"]);

  const customerName = text("customer_name", 120);
  if (customerName !== null && customerName.length < 2) problems.push(["customer_name", "inválido (mín. 2 caracteres)"]);
  const cpf = digits(body.customer_cpf);
  if (!cpf) problems.push(["customer_cpf", "ausente"]); else if (!validCpf(cpf)) problems.push(["customer_cpf", "inválido (CPF inválido)"]);
  const emailRaw = text("customer_email", 255);
  const email = emailRaw ? emailRaw.toLowerCase() : null;
  if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) problems.push(["customer_email", "inválido (e-mail)"]);
  const phone = digits(body.customer_phone);
  if (!phone) problems.push(["customer_phone", "ausente"]); else if (phone.length !== 10 && phone.length !== 11) problems.push(["customer_phone", "inválido (10 ou 11 dígitos)"]);
  const cep = digits(body.cep);
  if (!cep) problems.push(["cep", "ausente"]); else if (cep.length !== 8) problems.push(["cep", "inválido (8 dígitos)"]);
  const street = text("address_street", 160);
  if (street !== null && street.length < 2) problems.push(["address_street", "inválido (mín. 2 caracteres)"]);
  const number = text("address_number", 20);
  const complement = text("address_complement", 120, false);
  const neighborhood = text("address_neighborhood", 100);
  if (neighborhood !== null && neighborhood.length < 2) problems.push(["address_neighborhood", "inválido (mín. 2 caracteres)"]);
  const city = text("address_city", 100);
  if (city !== null && city.length < 2) problems.push(["address_city", "inválido (mín. 2 caracteres)"]);
  const stateRaw = text("address_state", 2);
  const state = stateRaw ? stateRaw.toUpperCase() : null;
  if (state !== null && !UFS.includes(state)) problems.push(["address_state", "inválido (sigla de 2 letras, ex.: SP)"]);
  // A rota do rastreio é montada pelo estado: CEP de outro estado geraria o trajeto errado.
  if (cep.length === 8 && state !== null && UFS.includes(state)) {
    const cepUf = ufForCep(cep);
    if (cepUf === null) problems.push(["cep", "inválido (CEP inexistente)"]);
    else if (cepUf !== state) problems.push(["cep", `não pertence ao estado ${state} (este CEP é de ${cepUf})`]);
  }

  if (problems.length > 0) {
    const label = (field: string) => {
      const m = field.match(/^items\.(\d+)\.(.+)$/);
      if (m) return `Produto ${Number(m[1]) + 1} (${m[2]})`;
      return LABELS[field] ?? field;
    };
    return {
      ok: false,
      message: `Corrija: ${problems.map(([f, why]) => `${label(f)} ${why}`).join("; ")}`,
      invalid_fields: [...new Set(problems.map(([f]) => f))],
    };
  }

  return {
    ok: true,
    order: {
      external_reference: reference,
      items,
      amount_cents: amount as number,
      customer_name: customerName as string,
      customer_cpf: cpf,
      customer_email: email as string,
      customer_phone: phone,
      cep,
      address_street: street as string,
      address_number: number as string,
      address_complement: complement,
      address_neighborhood: neighborhood as string,
      address_city: city as string,
      address_state: state as string,
    },
  };
}

/** Código curto exibido ao cliente: os 8 primeiros caracteres do id do pedido. */
export const trackingCode = (orderId: string): string => orderId.slice(0, 8).toUpperCase();
