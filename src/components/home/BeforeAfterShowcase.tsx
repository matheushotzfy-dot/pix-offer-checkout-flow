import { useState } from "react";
import { cn } from "@/lib/utils";
import { beforeAfterImages } from "@/data/product";

export interface BeforeAfterShowcaseProps {
  className?: string;
}

/**
 * Vitrine de antes e depois com as fotos reais da marca. A primeira foto fica
 * em destaque; as miniaturas trocam a foto principal (sem carrossel automático
 * para a pessoa conseguir comparar com calma).
 */
export const BeforeAfterShowcase = ({ className }: BeforeAfterShowcaseProps) => {
  const [active, setActive] = useState(0);
  const current = beforeAfterImages[active] ?? beforeAfterImages[0];

  return (
    <div className={cn("space-y-3", className)}>
      <div className="rounded-3xl overflow-hidden border border-ink/10 shadow-paper-lg bg-card">
        <img
          src={current.src}
          alt={current.alt}
          loading="lazy"
          decoding="async"
          width={1080}
          height={1080}
          className="w-full block aspect-square object-cover"
        />
      </div>
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Fotos do produto em uso">
        {beforeAfterImages.map((img, i) => (
          <button
            key={img.src}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={`Ver foto de uso ${i + 1}`}
            onClick={() => setActive(i)}
            className={cn(
              "rounded-2xl overflow-hidden border-2 bg-card transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              i === active ? "border-cobalt shadow-paper" : "border-ink/10 opacity-70 hover:opacity-100",
            )}
          >
            <img src={img.src} alt="" loading="lazy" decoding="async" width={200} height={200} className="w-full aspect-square object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
};
