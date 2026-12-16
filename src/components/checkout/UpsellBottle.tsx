import { useEffect, useRef } from "react";
import { Check, Plus, Sparkles, Zap } from "lucide-react";
import { formatBRL, productImages, UPSELL_BOTTLE } from "@/data/product";
import { cn } from "@/lib/utils";
import { logUpsellEvent } from "@/lib/upsellTracking";
import { capiTrack } from "@/lib/pixel";

interface UpsellBottleProps {
  active: boolean;
  onToggle: (next: boolean) => void;
  /** Kit base selecionado — usado no rastreamento do order bump. */
  offerType: string;
  /** Total atual do carrinho em centavos (combo + frasco extra), para medir ticket. */
  totalCents: number;
  className?: string;
}

/**
 * Oferta minimalista de +1 frasco por R$ 14,99.
 * Aparece independentemente do kit escolhido, logo abaixo do card da oferta.
 *
 * Rastreamento: impressão (quando o bloco entra na viewport), adição e remoção
 * vão para `upsell_events`; a adição também dispara um AddToCart no Meta CAPI
 * com o SKU do frasco extra, para o algoritmo aprender quem compra ticket maior.
 */
export const UpsellBottle = ({ active, onToggle, offerType, totalCents, className }: UpsellBottleProps) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const impressed = useRef(false);

  // Impressão: só conta quando o cliente realmente vê a oferta.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !impressed.current) {
            impressed.current = true;
            logUpsellEvent({
              stage: "impression",
              offerType,
              upsellActive: false,
              amountCents: totalCents,
            });
            observer.disconnect();
          }
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // offerType/totalCents intencionalmente fora das deps: a impressão é única.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = () => {
    const next = !active;
    onToggle(next);

    logUpsellEvent({
      stage: next ? "added" : "removed",
      offerType,
      upsellActive: next,
      amountCents: next ? totalCents + UPSELL_BOTTLE.priceCents : Math.max(0, totalCents - UPSELL_BOTTLE.priceCents),
    });

    if (next) {
      void capiTrack(
        "AddToCart",
        {
          currency: "BRL",
          value: UPSELL_BOTTLE.priceCents / 100,
          content_type: "product",
          content_ids: ["item-extra"],
          contents: [{ id: "item-extra", quantity: 1, item_price: UPSELL_BOTTLE.priceCents / 100 }],
          num_items: 1,
          content_name: "Order bump · item extra",
          base_offer: offerType,
        },
        { eventId: `upsell_add_${offerType}_${Date.now()}` },
      );
    }
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={handleToggle}
      className={cn(
        "group relative w-full overflow-hidden rounded-xl sm:rounded-2xl border-2 px-3.5 py-3 text-left transition-all duration-300",
        active
          ? "border-terracotta bg-terracotta-soft shadow-paper ring-2 ring-terracotta/15"
          : "border-honey bg-gradient-to-br from-honey-soft via-background to-lilac/15 shadow-paper animate-bump-border hover:border-terracotta",
        className,
      )}
    >
      {/* brilho suave passando */}
      <span className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-18deg] bg-gradient-to-r from-transparent via-background/70 to-transparent animate-upsell-shine" />

      <span className="pointer-events-none absolute -top-px left-0 right-0 h-0.5 bg-gradient-cobalt" />

      <div className="relative flex items-center gap-3">
        <div className="relative shrink-0">
          <div className="h-12 w-12 overflow-hidden rounded-lg border-2 border-background bg-honey-soft shadow-paper">
            <img
              src={productImages.pack1}
              alt="Item extra"
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-honey animate-upsell-sparkle" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.14em] text-cobalt">
            <Zap className="h-3 w-3" strokeWidth={3} /> Oferta única desta tela
          </p>

          <p className="flex flex-wrap items-baseline gap-x-1.5 font-display font-black leading-tight tracking-tight">
            <span className="text-[15px]">
              <Plus className="mr-0.5 inline h-3 w-3" strokeWidth={3} />1 item extra por
            </span>
            <span className="text-[20px] text-cobalt">{formatBRL(UPSELL_BOTTLE.priceCents)}</span>
            <span className="text-[11px] font-bold text-stone line-through opacity-70">{formatBRL(UPSELL_BOTTLE.oldPriceCents)}</span>
          </p>
          <p className="text-[10.5px] font-bold leading-snug text-terracotta">
            {active ? "Item extra adicionado ✓" : "Maximize seus resultados — só nesta compra."}
          </p>
        </div>

        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300",
            active
              ? "border-terracotta bg-terracotta text-background scale-105"
              : "border-ink/20 bg-background text-transparent group-hover:border-terracotta/60",
          )}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
      </div>


    </button>
  );
};
