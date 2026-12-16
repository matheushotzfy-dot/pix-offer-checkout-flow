import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Check, Gift, Plus } from "lucide-react";
import { formatBRL, UPSELL_KIT, UPSELL_KIT5 } from "@/data/product";
import { cn } from "@/lib/utils";
import { logUpsellEvent } from "@/lib/upsellTracking";
import { capiTrack } from "@/lib/pixel";

interface UpsellKitRitualProps {
  active: boolean;
  onToggle: (next: boolean) => void;
  /** Combo base selecionado — usado no rastreamento do order bump. */
  offerType: string;
  /** Total atual do carrinho em centavos, para medir ticket médio. */
  totalCents: number;
  /** Qual kit estampado este card oferece (trio por padrão). */
  variant?: "trio" | "five";
  className?: string;
}

/**
 * Order bump 2: Kit Ritual Completo (Creme Popozuda + Sérum Lisinha + Sérum
 * Clarinha) por R$ 29,99, exibido logo abaixo do bump de R$ 14,99.
 *
 * Rastreamento: `kit_impression`, `kit_added` e `kit_removed` em
 * `upsell_events`; a adição dispara AddToCart no Meta com SKU próprio.
 */
const VARIANTS = {
  trio: { kit: UPSELL_KIT, stage: "kit", prints: "Floral, borboletas e corações" },
  five: { kit: UPSELL_KIT5, stage: "kit5", prints: "Gatinhos, frutas, arco-íris, estrelas, folhagem" },
} as const;

export const UpsellKitRitual = ({ active, onToggle, offerType, totalCents, variant = "trio", className }: UpsellKitRitualProps) => {
  const { kit: KIT, stage, prints } = VARIANTS[variant];
  const ref = useRef<HTMLButtonElement | null>(null);
  const impressed = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !impressed.current) {
            impressed.current = true;
            logUpsellEvent({ stage: `${stage}_impression` as const, offerType, upsellActive: false, amountCents: totalCents });
            observer.disconnect();
          }
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = () => {
    const next = !active;
    onToggle(next);

    logUpsellEvent({
      stage: next ? (`${stage}_added` as const) : (`${stage}_removed` as const),
      offerType,
      upsellActive: next,
      amountCents: next ? totalCents + KIT.priceCents : Math.max(0, totalCents - KIT.priceCents),
    });

    if (next) {
      void capiTrack(
        "AddToCart",
        {
          currency: "BRL",
          value: KIT.priceCents / 100,
          content_type: "product",
          content_ids: [KIT.id],
          contents: [{ id: KIT.id, quantity: KIT.quantity, item_price: KIT.priceCents / 100 / KIT.quantity }],
          num_items: KIT.quantity,
          content_name: `Order bump · ${KIT.shortLabel}`,
          base_offer: offerType,
        },
        { eventId: `upsell_${stage}_${offerType}_${Date.now()}` },
      );
    }
  };

  const discountPct = Math.round(((KIT.oldPriceCents - KIT.priceCents) / KIT.oldPriceCents) * 100);

  return (
    <Button
      variant="ghost"
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={handleToggle}
      className={cn(
        "group relative h-auto whitespace-normal w-full overflow-hidden rounded-xl sm:rounded-2xl border-2 px-3.5 py-3 text-left transition-all duration-300",
        active
          ? "border-terracotta bg-terracotta-soft shadow-paper ring-2 ring-terracotta/15"
          : "border-ink/15 bg-surface-warm shadow-paper hover:border-terracotta",
        className,
      )}
    >
      <span className="pointer-events-none absolute -top-px left-0 right-0 h-0.5 bg-gradient-cobalt" />

      <div className="relative flex items-center gap-3">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 border-background bg-background shadow-paper">
          <img
            src={KIT.image}
            alt={KIT.shortLabel}
            className="h-full w-full object-contain"
            loading="lazy"
            decoding="async"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.14em] text-terracotta">
            <Gift className="h-3 w-3" strokeWidth={3} /> Para dias de chuva · −{discountPct}%
          </p>

          <p className="font-display text-[14px] font-black leading-tight tracking-tight">
            <Plus className="mr-0.5 inline h-3 w-3" strokeWidth={3} />
            {KIT.shortLabel}
          </p>
          {/* A lista de estampas ocupa sempre duas linhas: assim os dois cards
              ficam com a mesma altura, sem palavra órfã no meio. */}
          <p className="flex min-h-[3em] items-center text-[10.5px] leading-snug text-stone [text-wrap:balance]">
            {prints}
          </p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-display text-[19px] font-black leading-none text-cobalt">
              {formatBRL(KIT.priceCents)}
            </span>
            <span className="text-[11px] font-bold text-stone line-through opacity-70">
              {formatBRL(KIT.oldPriceCents)}
            </span>
            <span className="text-[9px] font-black uppercase tracking-[0.1em] text-moss">
              mesmo frete
            </span>
          </p>
        </div>

        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300",
            active
              ? "scale-105 border-terracotta bg-terracotta text-background"
              : "border-ink/20 bg-background text-transparent group-hover:border-terracotta/60",
          )}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
      </div>
    </Button>
  );
};
