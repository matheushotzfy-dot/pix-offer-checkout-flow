// Handoff do checkout -> página do PIX.
//
// A função `create-order` já devolve o pix_code/pix_qr_image junto com o pedido.
// Antes desse handoff, a página /pix ignorava esses dados e fazia mais duas
// chamadas (get-order e, às vezes, generate-pix) antes de mostrar o código —
// somando segundos de espera justamente no momento mais crítico do funil.
// Guardamos o snapshot em sessionStorage (com fallback em localStorage) para
// renderizar o PIX instantaneamente e revalidar em background.

export interface PixHandoff {
  id: string;
  amount_cents: number;
  quantity: number;
  offer_type: string;
  upsell_bottle?: boolean;
  upsell_clarinha?: boolean;
  upsell_kit?: boolean;
  upsell_kit_flash?: boolean;
  upsell_kit5?: boolean;
  upsell_kit5_flash?: boolean;
  upsell_spray?: boolean;
  brush_units?: number;
  brush_cents?: number;
  brush_mode?: string;
  /** Cor de cada guarda-chuva (uma por unidade). */
  colors?: string[];
  customer_name: string;
  customer_email: string;
  address_street: string;
  address_number: string;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
  cep: string;
  pix_code: string | null;
  pix_qr_image: string | null;
  status: string;
  created_at: string;
  saved_at: number;
}

const key = (orderId: string) => `pix_handoff:${orderId}`;
const MAX_AGE_MS = 30 * 60 * 1000; // 30 min: mesma janela do PIX

export function savePixHandoff(data: Omit<PixHandoff, "saved_at">): void {
  const payload = JSON.stringify({ ...data, saved_at: Date.now() });
  try { sessionStorage.setItem(key(data.id), payload); } catch { /* storage indisponível */ }
  try { localStorage.setItem(key(data.id), payload); } catch { /* storage indisponível */ }
}

export function readPixHandoff(orderId: string): PixHandoff | null {
  const raw = (() => {
    try { const s = sessionStorage.getItem(key(orderId)); if (s) return s; } catch { /* noop */ }
    try { return localStorage.getItem(key(orderId)); } catch { /* noop */ }
    return null;
  })();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PixHandoff;
    if (!parsed?.id || parsed.id !== orderId) return null;
    if (!parsed.pix_code) return null;
    if (Date.now() - (parsed.saved_at ?? 0) > MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPixHandoff(orderId: string): void {
  try { sessionStorage.removeItem(key(orderId)); } catch { /* noop */ }
  try { localStorage.removeItem(key(orderId)); } catch { /* noop */ }
}

// Acorda os isolates das Edge Functions enquanto o cliente lê a oferta.
// Um OPTIONS (preflight de CORS) é barato, não cria nada no banco e evita o
// cold start de ~1-2s no momento em que o pedido é realmente enviado.
export function warmOrderFunctions(): void {
  const base = import.meta.env.VITE_SUPABASE_URL;
  if (!base) return;
  for (const fn of ["create-order", "generate-pix"]) {
    try {
      void fetch(`${base}/functions/v1/${fn}`, {
        method: "OPTIONS",
        headers: {
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type,authorization",
        },
        mode: "cors",
        keepalive: true,
      }).catch(() => {});
    } catch { /* rede indisponível: seguimos normalmente */ }
  }
}
