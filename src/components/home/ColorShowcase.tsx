import { useState } from "react";
import { cn } from "@/lib/utils";
import { productColors, type ColorId } from "@/data/product";

export interface ColorShowcaseProps {
  className?: string;
}

/**
 * Vitrine das 5 cores do guarda-chuva. A cor tocada aparece em destaque; é só
 * vitrine — a cor de cada unidade é escolhida no checkout.
 */
export const ColorShowcase = ({ className }: ColorShowcaseProps) => {
  const [active, setActive] = useState<ColorId>("azul-escuro");
  const current = productColors.find((c) => c.id === active) ?? productColors[0];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="relative rounded-3xl overflow-hidden border border-ink/10 shadow-paper-lg bg-card">
        <img
          src={current.image}
          alt={`Guarda-chuva Vivenpro na cor ${current.label}`}
          loading="lazy"
          decoding="async"
          width={900}
          height={900}
          className="w-full block aspect-square object-cover"
        />
        <span className="absolute left-3 bottom-3 rounded-full bg-card/95 backdrop-blur px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-ink shadow-soft">
          {current.label}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Cores disponíveis">
        {productColors.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={c.id === active}
            aria-label={c.label}
            onClick={() => setActive(c.id)}
            className={cn(
              "rounded-2xl overflow-hidden border-2 bg-card transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              c.id === active ? "border-cobalt shadow-paper scale-[1.04]" : "border-ink/10 opacity-80 hover:opacity-100",
            )}
          >
            <img src={c.image} alt="" loading="lazy" decoding="async" width={160} height={160} className="w-full aspect-square object-cover" />
            <span className="block py-1 text-[9px] font-bold leading-tight text-ink">{c.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
