import { useEffect, useRef } from "react";
import { Check, Loader2, Lock, Sparkles } from "lucide-react";
import { formatBRL } from "@/data/product";

export interface FlashOfferContent {
  kicker: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  priceCents: number;
  oldPriceCents: number;
  items: string[];
}

interface Props {
  open: boolean;
  submitting: boolean;
  offer: FlashOfferContent;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Oferta única exibida entre o formulário e o PIX (e também depois do
 * pagamento, na tela pós-venda). Decisão binária, sem scroll e sem campo novo:
 * qualquer um dos dois botões segue o fluxo imediatamente.
 */
export const FlashOffer = ({ open, submitting, offer, onAccept, onDecline }: Props) => {
  const acceptRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    acceptRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onDecline();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, submitting, onDecline]);

  if (!open) return null;

  const savings = Math.max(0, offer.oldPriceCents - offer.priceCents);
  const discountPct = offer.oldPriceCents > 0 ? Math.round((savings / offer.oldPriceCents) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={offer.title}
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none p-0 sm:items-center sm:p-6"
    >
      <div className="absolute inset-0 bg-ink/65 backdrop-blur-sm animate-in fade-in duration-150" />

      <div className="relative max-h-[100dvh] w-full max-w-[430px] overflow-y-auto overscroll-contain rounded-t-[2rem] border border-ink/10 bg-background shadow-paper-lg animate-in slide-in-from-bottom-6 duration-200 sm:rounded-[2rem] sm:zoom-in-95">
        <div className="flex items-center justify-center gap-2 bg-primary px-4 py-2.5">
          <Sparkles className="h-3.5 w-3.5 text-primary-foreground/90" strokeWidth={2.5} />
          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-primary-foreground">
            Oferta exclusiva deste pedido
          </span>
        </div>

        <div className="px-4 pb-3 pt-4 min-[380px]:px-5 [@media(min-height:700px)]:pt-5 sm:px-6 sm:pt-6">
          <div className="flex items-start gap-4">
            <div className="relative h-[84px] w-[84px] shrink-0 [@media(min-height:700px)]:h-[104px] [@media(min-height:700px)]:w-[96px] overflow-hidden rounded-2xl bg-secondary ring-1 ring-ink/10">
              <img
                loading="lazy"
                decoding="async"
                src={offer.image}
                alt={offer.imageAlt}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[9.5px] font-black uppercase tracking-[0.18em] text-primary/70">{offer.kicker}</p>
              <h2 className="mt-1.5 font-display text-[19px] min-[380px]:text-[22px] font-black leading-none tracking-tight text-ink">
                {offer.title}
              </h2>
              <p className="mt-2 text-[13px] leading-snug text-foreground/70">{offer.description}</p>
            </div>
          </div>

          <ul className="mt-3 space-y-1 [@media(min-height:700px)]:mt-4 [@media(min-height:700px)]:space-y-1.5">
            {offer.items.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[12.5px] font-semibold text-foreground/80">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" strokeWidth={3} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-ink/[0.07] bg-secondary/60 px-4 py-2.5 [@media(min-height:700px)]:mt-4 [@media(min-height:700px)]:py-3.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone">Só agora, neste pedido</p>
              <div className="mt-1 flex items-end gap-2">
                <span className="font-display text-[28px] min-[380px]:text-[32px] font-black leading-none tracking-tight text-primary">
                  {formatBRL(offer.priceCents)}
                </span>
                <span className="mb-1 text-xs text-stone line-through">{formatBRL(offer.oldPriceCents)}</span>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-primary">
              −{discountPct}%
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-stone">
            <span>Você economiza {formatBRL(savings)}</span>
            <span>Junto no mesmo frete</span>
          </div>
        </div>

        <div className="space-y-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] min-[380px]:px-5 sm:px-6 sm:pb-6">
          <button
            ref={acceptRef}
            type="button"
            disabled={submitting}
            onClick={onAccept}
            className="press-sm flex h-12 [@media(min-height:700px)]:h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-display text-[17px] font-black tracking-tight text-primary-foreground shadow-paper disabled:opacity-70"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Check className="h-[18px] w-[18px]" strokeWidth={3} />
                Adicionar por {formatBRL(offer.priceCents)}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={onDecline}
            className="h-10 w-full rounded-2xl text-[13px] font-bold text-stone transition-colors hover:text-ink disabled:opacity-70"
          >
            Não, obrigado
          </button>

          <p className="flex items-center justify-center gap-1.5 pt-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-stone/80">
            <Lock className="h-3 w-3" />
            Escolha segura
          </p>
        </div>
      </div>
    </div>
  );
};
