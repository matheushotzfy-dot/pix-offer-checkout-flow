import { useEffect, useRef } from "react";
import { Check, Plus, Sparkles } from "lucide-react";
import { BRUSH_OLD_UNIT_CENTS, brushImage, formatBRL } from "@/data/product";
import { cn } from "@/lib/utils";
import { logUpsellEvent } from "@/lib/upsellTracking";

export interface BrushBumpProps {
  /** Identificador do cartão no funil (`brush_bump` ou `brush_single`). */
  trackingId: "brush_bump" | "brush_single";
  units: number;
  priceCents: number;
  title: string;
  subtitle: string;
  kicker: string;
  active: boolean;
  onToggle: (next: boolean) => void;
  offerType: string;
  totalCents: number;
  compact?: boolean;
}

/**
 * Cartão de item extra da escova lingual. Botão inteiro clicável, com foto
 * da quantidade certa de escovas, preço riscado e marcador de seleção.
 */
export const BrushBump = ({
  trackingId, units, priceCents, title, subtitle, kicker, active, onToggle, offerType, totalCents, compact,
}: BrushBumpProps) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const impressed = useRef(false);
  const oldCents = BRUSH_OLD_UNIT_CENTS * units;
  const pct = Math.max(0, Math.round(((oldCents - priceCents) / oldCents) * 100));

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !impressed.current) {
        impressed.current = true;
        logUpsellEvent({ stage: `${trackingId}_impression` as const, offerType, upsellActive: false, amountCents: totalCents });
        observer.disconnect();
      }
    }, { threshold: 0.5 });
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    const next = !active;
    onToggle(next);
    logUpsellEvent({
      stage: next ? (`${trackingId}_added` as const) : (`${trackingId}_removed` as const),
      offerType,
      upsellActive: next,
      amountCents: next ? totalCents + priceCents : Math.max(0, totalCents - priceCents),
    });
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={toggle}
      className={cn(
        "group relative w-full min-w-0 overflow-hidden rounded-2xl border-2 text-left transition-all duration-200",
        compact ? "px-3 py-2.5" : "px-3 py-3",
        active
          ? "border-primary bg-lilac-soft ring-2 ring-primary/15"
          : "border-dashed border-primary/40 bg-card hover:border-primary",
      )}
    >
      <div className="flex items-center gap-3">
        <div className={cn("shrink-0 overflow-hidden rounded-xl bg-secondary ring-1 ring-ink/10", compact ? "h-12 w-12" : "h-16 w-16")}>
          <img src={brushImage(units)} alt={title} className="h-full w-full object-cover" loading="lazy" decoding="async" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-[9.5px] font-black uppercase tracking-[0.14em] text-primary">
            <Sparkles className="h-3 w-3 shrink-0" strokeWidth={3} />
            <span className="truncate">{kicker} · −{pct}%</span>
          </p>
          <p className="mt-0.5 font-display text-[14px] font-black leading-tight tracking-tight text-ink">
            <Plus className="mr-0.5 inline h-3 w-3" strokeWidth={3} />
            {title}
          </p>
          <p className="truncate text-[11px] leading-snug text-stone">{subtitle}</p>
          <p className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-display text-[18px] font-black leading-none text-primary">{formatBRL(priceCents)}</span>
            <span className="text-[11px] font-bold text-stone line-through opacity-70">{formatBRL(oldCents)}</span>
          </p>
        </div>
        <span
          aria-hidden
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all",
            active ? "border-primary bg-primary text-primary-foreground" : "border-ink/20 bg-background text-transparent",
          )}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </span>
      </div>
    </button>
  );
};
