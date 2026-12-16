import { useEffect, useRef } from "react";
import { Check, Loader2, Lock, Zap } from "lucide-react";
import { formatBRL, UPSELL_KIT, type FlashKitId } from "@/data/product";
import { Button } from "@/components/ui/button";

export interface FlashKitsOfferProps {
  open: boolean;
  submitting: boolean;
  kits: FlashKitId[];
  onConfirm: (accepted: FlashKitId[]) => void;
}

/** A single, explicit yes/no decision before creating the PIX. */
export const FlashKitsOffer = ({ open, submitting, kits, onConfirm }: FlashKitsOfferProps) => {
  const mainRef = useRef<HTMLButtonElement | null>(null);
  const visible = open && kits.includes("trio");

  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mainRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previousOverflow; };
  }, [visible]);

  if (!visible) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Oferta relâmpago" className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-ink/65 backdrop-blur-sm animate-in fade-in duration-150" />
      <div className="relative max-h-[100dvh] w-full max-w-[430px] overflow-y-auto overscroll-contain rounded-t-[2rem] border border-ink/10 bg-background shadow-paper-lg animate-in slide-in-from-bottom-6 duration-200 sm:rounded-[2rem]">
        <div className="flex items-center justify-center gap-2 bg-primary px-4 py-2.5">
          <Zap className="h-3.5 w-3.5 fill-current text-primary-foreground" />
          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-primary-foreground">Oferta relâmpago</span>
        </div>

        <div className="px-4 pt-4 text-center min-[380px]:px-5 sm:px-6">
          <h2 className="font-display text-[21px] font-black leading-tight text-ink">Mais 3 guarda-chuvas estampados</h2>
          <p className="mt-1 text-[13px] text-foreground/70">Vão juntos no mesmo frete do seu pedido.</p>
          <img src={UPSELL_KIT.image} alt={UPSELL_KIT.shortLabel} className="mx-auto mt-3 h-[150px] w-full object-contain sm:h-[180px]" />
          <p className="mt-2 text-xs text-stone">Floral · Borboletas · Corações</p>
          <div className="mt-3 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
            <span className="text-sm text-stone line-through">{formatBRL(UPSELL_KIT.priceCents)}</span>
            <span className="font-display text-[32px] font-black leading-tight text-primary">{formatBRL(UPSELL_KIT.flashPriceCents)}</span>
          </div>
        </div>

        <div className="space-y-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 min-[380px]:px-5 sm:px-6 sm:pb-6">
          <Button
            ref={mainRef}
            type="button"
            disabled={submitting}
            onClick={() => onConfirm(["trio"])}
            className="press-sm h-auto min-h-14 w-full whitespace-normal rounded-xl px-3 py-3 font-display text-sm font-black shadow-paper"
          >
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
            Sim, adicionar por {formatBRL(UPSELL_KIT.flashPriceCents)} e gerar PIX
          </Button>
          <Button
            variant="outline"
            type="button"
            disabled={submitting}
            onClick={() => onConfirm([])}
            className="h-auto min-h-11 w-full whitespace-normal rounded-xl px-3 py-2 text-[13px] font-bold"
          >
            Recusar e continuar para o PIX
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-stone/80">
            <Lock className="h-3 w-3" /> Compra segura
          </p>
        </div>
      </div>
    </div>
  );
};