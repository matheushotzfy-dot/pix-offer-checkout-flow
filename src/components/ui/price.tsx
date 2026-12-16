import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Preço no estilo de grandes lojas: "R$" pequeno, reais grandes e centavos
 * sobrescritos. O texto acessível continua sendo o valor completo ("R$ 19,99").
 */
export interface PriceProps extends Omit<ComponentProps<"span">, "children"> {
  cents: number;
  /** Escala visual do valor em reais. */
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
}

const SIZES: Record<NonNullable<PriceProps["size"]>, { whole: string; small: string }> = {
  sm: { whole: "text-base", small: "text-[10px]" },
  md: { whole: "text-2xl", small: "text-xs" },
  lg: { whole: "text-[28px] sm:text-[32px]", small: "text-[13px]" },
  xl: { whole: "text-[38px]", small: "text-base" },
  "2xl": { whole: "text-[56px]", small: "text-xl" },
};

export const Price = ({ cents, size = "md", className, ...rest }: PriceProps) => {
  const safe = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  const whole = Math.floor(safe / 100).toLocaleString("pt-BR");
  const frac = String(safe % 100).padStart(2, "0");
  const s = SIZES[size];

  return (
    <span
      aria-label={`R$ ${whole},${frac}`}
      className={cn("inline-flex items-start font-display font-bold tabular-nums leading-none tracking-tight whitespace-nowrap", className)}
      {...rest}
    >
      <span aria-hidden className={cn(s.small, "font-semibold mt-[0.18em] mr-[0.22em] opacity-80")}>R$</span>
      <span aria-hidden className={s.whole}>{whole}</span>
      <span aria-hidden className={cn(s.small, "font-bold mt-[0.12em] ml-[0.08em]")}>,{frac}</span>
    </span>
  );
};
