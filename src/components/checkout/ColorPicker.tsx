import { Check, Palette } from "lucide-react";
import { cn } from "@/lib/utils";
import { productColors, type ColorId } from "@/data/product";

export interface ColorPickerProps {
  /** Uma cor por unidade do pedido (já normalizada). */
  colors: ColorId[];
  onChange: (next: ColorId[]) => void;
  className?: string;
}

/** Escolha da cor de cada guarda-chuva do kit (1 linha por unidade). */
export const ColorPicker = ({ colors, onChange, className }: ColorPickerProps) => {
  const setAt = (index: number, color: ColorId) => {
    const next = [...colors];
    next[index] = color;
    onChange(next);
  };

  return (
    <section aria-label="Escolha as cores" className={cn("bg-card border-2 border-cobalt/20 rounded-[1.75rem] p-4 shadow-paper", className)}>
      <div className="flex items-center gap-2 mb-1">
        <Palette className="h-4 w-4 text-cobalt" />
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-cobalt">
          {colors.length === 1 ? "Escolha a cor" : `Escolha as ${colors.length} cores`}
        </p>
      </div>
      <p className="text-xs text-stone mb-3">Toque na cor de cada guarda-chuva do seu pedido.</p>

      <div className="space-y-3">
        {colors.map((current, i) => {
          const label = productColors.find((c) => c.id === current)?.label ?? "";
          return (
            <div key={`unit-${i + 1}`}>
              {colors.length > 1 && (
                <p className="text-[11px] font-bold text-ink mb-1.5">
                  Guarda-chuva {i + 1} · <span className="text-cobalt">{label}</span>
                </p>
              )}
              <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={`Cor do guarda-chuva ${i + 1}`}>
                {productColors.map((c) => {
                  const active = c.id === current;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={c.label}
                      onClick={() => setAt(i, c.id)}
                      className={cn(
                        "relative rounded-xl overflow-hidden border-2 bg-surface-soft transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active ? "border-cobalt shadow-soft" : "border-ink/10 opacity-75 hover:opacity-100",
                      )}
                    >
                      <img src={c.image} alt="" loading="lazy" decoding="async" width={120} height={120} className="w-full aspect-square object-cover" />
                      <span className="block py-0.5 text-[9px] font-bold leading-tight text-ink truncate px-0.5">{c.label}</span>
                      {active && (
                        <span className="absolute right-1 top-1 h-4 w-4 rounded-full bg-cobalt flex items-center justify-center">
                          <Check className="h-2.5 w-2.5 text-primary-foreground" strokeWidth={4} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
