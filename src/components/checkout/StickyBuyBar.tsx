import { ArrowRight } from "lucide-react";
import { Price } from "@/components/ui/price";
import { formatBRL } from "@/data/product";
import { cn } from "@/lib/utils";

interface Props {
  priceCents: number;
  oldPriceCents?: number;
  label?: string;
  onClick: () => void;
  visible?: boolean;
  disabled?: boolean;
}

export const StickyBuyBar = ({ priceCents, oldPriceCents, label = "Comprar agora", onClick, visible = true, disabled }: Props) => {
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 transition-transform duration-300",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="mx-auto max-w-[480px] px-4 pb-3 safe-bottom pt-3 glass border-t border-ink/10">
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-stone font-bold">
              Total
            </p>
            <div className="flex items-baseline gap-2">
              <Price cents={priceCents} size="lg" className="text-ink" />
              {oldPriceCents && (
                <p className="text-xs font-medium text-stone line-through tabular-nums">
                  {formatBRL(oldPriceCents)}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="flex-1 h-14 rounded-2xl bg-cobalt text-primary-foreground font-display font-semibold text-[15px] tracking-tight shadow-press press flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {label}
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
