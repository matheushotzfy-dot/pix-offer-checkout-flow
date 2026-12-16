// Rastreamento dedicado do order bump (+1 frasco por R$ 14,99).
//
// Objetivo: medir com precisão se a oferta extra aumenta o ticket médio e se
// ela prejudica (ou não) a conversão do checkout. Toda etapa do micro-funil é
// registrada em `public.upsell_events`:
//
//   impression      -> o bloco da oferta ficou visível na tela
//   added           -> cliente marcou o frasco extra
//   removed         -> cliente desmarcou
//   checkout_submit -> cliente enviou o formulário (com ou sem a oferta)
//
// Erros de rede NUNCA podem quebrar o checkout: tudo é fire-and-forget.
import { supabase } from "@/integrations/supabase/client";
import { readUtms } from "@/lib/utmStore";

export type UpsellStage =
  | "impression"
  | "added"
  | "removed"
  | "checkout_submit"
  | "clarinha_impression"
  | "clarinha_added"
  | "clarinha_declined"
  | "clarinha_abandoned"
  // Oferta pós-pagamento (Item histórico), exibida depois do PIX aprovado.
  | "postsell_impression"
  | "postsell_added"
  | "postsell_declined"
  | "postsell_abandoned"
  // Order bump do item histórico na tela de dados.
  | "kit_impression"
  | "kit_added"
  | "kit_removed"
  // Oferta relâmpago do Kit Ritual (R$ 19,99) exibida antes do PIX.
  | "kitflash_impression"
  | "kitflash_added"
  | "kitflash_declined"
  // Kit de 5 estampados (bump R$ 49,99 e relâmpago R$ 29,99).
  | "kit5_impression"
  | "kit5_added"
  | "kit5_removed"
  | "kit5flash_impression"
  | "kit5flash_added"
  | "kit5flash_declined"
  // Oferta Dois — Spray Firminha (checkout e pós-pagamento).
  | "spray_impression"
  | "spray_added"
  | "spray_declined"
  | "spray_abandoned"
  // Escova lingual: item extra, "só 1 escova" e relâmpagos.
  | "brush_bump_impression" | "brush_bump_added" | "brush_bump_removed"
  | "brush_single_impression" | "brush_single_added" | "brush_single_removed"
  | "brush_flash_impression" | "brush_flash_added" | "brush_flash_declined"
  | "brush_single_flash_impression" | "brush_single_flash_added" | "brush_single_flash_declined";

const SESSION_KEY = "__capi_sid__";

/** Id de sessão estável (compartilhado com o CAPI para cruzar os dados). */
export function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const sid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY, sid);
    return sid;
  } catch {
    return `nostore_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface UpsellEventInput {
  stage: UpsellStage;
  /** Kit base escolhido (single | duo | trio | mega). */
  offerType?: string | null;
  /** Se o frasco extra está ativo no momento do evento. */
  upsellActive: boolean;
  /** Se a oferta relâmpago Item histórico estava aceita no momento do evento. */
  clarinhaActive?: boolean | null;
  /** Valor total do carrinho em centavos (kit + frasco extra + frete). */
  amountCents?: number | null;
  orderId?: string | null;
}

/** Dedupe de impressão: uma por sessão + oferta para não inflar o denominador. */
const sentOnce = new Set<string>();

export function logUpsellEvent(input: UpsellEventInput): void {
  if (typeof window === "undefined") return;

  const sessionId = getSessionId();

  if (input.stage === "impression" || input.stage === "clarinha_impression") {
    const key = `${input.stage}:${sessionId}`;
    if (sentOnce.has(key)) return;
    sentOnce.add(key);
  }

  const utms = readUtms();

  void supabase
    .from("upsell_events")
    .insert({
      session_id: sessionId,
      stage: input.stage,
      offer_type: input.offerType ?? null,
      upsell_active: input.upsellActive,
      clarinha_active: input.clarinhaActive ?? null,
      amount_cents: typeof input.amountCents === "number" ? Math.round(input.amountCents) : null,
      order_id: input.orderId ?? null,
      source_url: window.location.href.slice(0, 500),
      user_agent: navigator.userAgent.slice(0, 500),
      utm_source: (utms as Record<string, string | null>)?.utm_source ?? null,
    })
    .then(({ error }) => {
      if (error) console.warn("logUpsellEvent failed", input.stage, error.message);
    });
}

/**
 * Registro resiliente para quando o cliente ABANDONA a página com a oferta
 * Item histórico aberta (fecha a aba, volta, troca de app). O insert normal via
 * supabase-js é cancelado no unload, então usamos fetch keepalive/sendBeacon
 * direto no endpoint REST — é a única forma de o evento chegar ao banco.
 */
export function logUpsellEventBeacon(input: UpsellEventInput): void {
  if (typeof window === "undefined") return;

  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) return;

  const utms = readUtms() as Record<string, string | null> | null;
  const body = JSON.stringify({
    session_id: getSessionId(),
    stage: input.stage,
    offer_type: input.offerType ?? null,
    upsell_active: input.upsellActive,
    clarinha_active: input.clarinhaActive ?? null,
    amount_cents: typeof input.amountCents === "number" ? Math.round(input.amountCents) : null,
    order_id: input.orderId ?? null,
    source_url: window.location.href.slice(0, 500),
    user_agent: navigator.userAgent.slice(0, 500),
    utm_source: utms?.utm_source ?? null,
  });

  try {
    void fetch(`${url}/rest/v1/upsell_events`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: "return=minimal",
      },
      body,
    }).catch(() => {});
  } catch {
    /* nunca quebra o checkout */
  }
}
