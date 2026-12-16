import { Check, Gift } from "lucide-react";
import { Price } from "@/components/ui/price";
import { cn } from "@/lib/utils";
import { Offer, formatBRL } from "@/data/product";

interface Props {
  offer: Offer;
  selected: boolean;
  onSelect: () => void;
  index: number;
}

export const OfferCard = ({ offer, selected, onSelect }: Props) => {
  const featured = offer.highlight;
  const savings = offer.savingsVsSingleCents ?? (offer.oldPriceCents ? offer.oldPriceCents - offer.priceCents : 0);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "group relative w-full text-left rounded-2xl sm:rounded-3xl border-2 transition-all duration-300 px-3.5 py-4 sm:p-5 overflow-visible",
        featured
          ? "bg-gradient-to-br from-cobalt-soft via-card to-honey-soft/60 z-10 scale-[1.015] sm:scale-[1.025]"
          : "bg-card",
        selected
          ? "border-cobalt shadow-paper-lg ring-4 ring-cobalt/15"
          : featured
            ? "border-cobalt shadow-paper-lg ring-4 ring-honey/25 hover:ring-honey/40"
            : "border-ink/10 shadow-paper hover:border-ink/30",
      )}
    >
      {offer.badge && (
        <span
          className={cn(
            "absolute left-3 sm:left-4 rounded-full font-sans font-black tracking-[0.14em] uppercase shadow-paper border border-background",
            featured
              ? "-top-3 px-3 py-1 text-[10px] sm:text-[11px] animate-badge-glow"
              : "-top-2.5 sm:-top-3 px-2.5 sm:px-3 py-0.5 sm:py-1 text-[9px] sm:text-[10px]",
            offer.badgeTone === "lilac" ? "bg-lilac text-primary-foreground"
              : offer.badgeTone === "copper" ? "bg-copper text-primary-foreground"
              : offer.badgeTone === "aqua" ? "bg-aqua text-ink"
              : "bg-cobalt text-primary-foreground",
          )}
        >
          {offer.badge}
        </span>
      )}

      <div className="flex items-center gap-3 sm:gap-4">
        <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl sm:rounded-2xl bg-gradient-glass border border-ink/10 flex items-center justify-center shrink-0 overflow-hidden shadow-soft">
          <img
            src={offer.image}
            alt={offer.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>

        <div className="flex-1 min-w-0 pr-1">
          <p className="font-display font-bold text-[16px] sm:text-xl leading-[1.1] tracking-tight">
            {offer.title}
          </p>
          {offer.subtitle && (
            <p className="text-[10px] sm:text-xs text-foreground/60 mt-0.5 leading-snug line-clamp-2">
              {offer.subtitle}
            </p>

          )}
          {offer.quantity > 1 && (
            <p className="mt-1 text-[10px] sm:text-xs font-bold text-cobalt whitespace-nowrap">
              {formatBRL(Math.round(offer.priceCents / offer.quantity))} <span className="font-medium text-foreground/50">/ unidade</span>
            </p>
          )}
        </div>

        <div className="text-right shrink-0 pl-2 sm:pl-3 pb-8">
          {offer.oldPriceCents && (
            <p className="text-[11px] font-medium text-stone line-through opacity-70 tabular-nums">
              {formatBRL(offer.oldPriceCents)}
            </p>
          )}
          <Price
            cents={offer.priceCents}
            size="lg"
            className={cn("mt-0.5", selected ? "text-cobalt" : "text-ink")}
          />
          {savings > 0 && (
            <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-cobalt mt-1 leading-tight whitespace-nowrap">
              Economize {formatBRL(savings)}
            </p>
          )}

        </div>

        <div
          className={cn(
            "absolute right-3 bottom-3 h-6 w-6 sm:right-4 sm:bottom-4 sm:h-7 sm:w-7 rounded-full border flex items-center justify-center shrink-0 transition-all",
            selected ? "bg-cobalt border-cobalt scale-110" : "bg-card border-ink/15",
          )}
        >
          {selected && <Check className="h-4 w-4 text-primary-foreground" strokeWidth={3.5} />}
        </div>
      </div>

      {offer.bonusImage && (
        <div
          className={cn(
            "mt-2.5 sm:mt-3 border-t border-dashed border-honey/60 overflow-hidden transition-all duration-300",
            selected
              ? "pt-3 sm:pt-4 rounded-xl bg-gradient-to-br from-honey/20 via-card to-honey/10 p-3 sm:p-4 border border-honey/40 border-dashed"
              : "pt-2.5 sm:pt-3 flex items-center gap-2",
          )}
        >
          {selected ? (
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden shrink-0 border border-honey/60 shadow-paper bg-background">
                <img
                  src={offer.bonusImage}
                  alt={offer.bonusLabel ?? "Brinde"}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <Gift className="h-3.5 w-3.5 text-honey shrink-0" strokeWidth={2.5} />
                  <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.14em] text-honey">
                    Brinde exclusivo
                  </span>
                </div>
                <p className="mt-1 text-sm sm:text-base font-black text-foreground leading-tight">
                  + {offer.bonusLabel ?? "Brinde"}
                </p>
                {offer.bonusDescription && (
                  <p className="mt-1 text-[11px] sm:text-xs text-foreground/70 leading-snug line-clamp-2">
                    {offer.bonusDescription}
                  </p>
                )}
                {offer.bonusValueCents ? (
                  <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-foreground/60">
                    <span className="line-through opacity-60">{formatBRL(offer.bonusValueCents)}</span>{" "}
                    <span className="font-black text-moss">{formatBRL(0)} hoje</span>
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 rounded-full bg-honey px-2.5 py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.12em] text-ink shadow-paper">
                Grátis
              </span>
            </div>
          ) : (
            <>
              <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full overflow-hidden shrink-0 border border-honey/60">
                <img
                  src={offer.bonusImage}
                  alt={offer.bonusLabel ?? "Brinde"}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <Gift className="h-3.5 w-3.5 text-honey shrink-0" strokeWidth={2.5} />
              <p className="flex-1 min-w-0 truncate text-[11px] sm:text-xs font-bold text-foreground/80">
                {offer.bonusLabel ?? "Brinde"}
              </p>
              <span className="shrink-0 rounded-full bg-honey px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-ink">
                Grátis
              </span>
            </>
          )}
        </div>
      )}


      {selected && offer.perks.length > 0 && (
        <ul className="grid grid-cols-1 gap-y-1.5 mt-3 pt-3 sm:mt-4 sm:pt-4 border-t border-ink/10 animate-pop-in">
          {offer.perks.map((p) => (
            <li key={p} className="flex items-start gap-1.5 text-[11px] sm:text-xs leading-snug text-foreground/80">
              <Check className="mt-0.5 h-3.5 w-3.5 text-cobalt shrink-0" strokeWidth={3.5} />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  );
};
