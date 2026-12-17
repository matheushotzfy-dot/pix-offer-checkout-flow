import { BrandMark } from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

/** Marca das páginas do cliente: caixa da ConX + "ConX Brasil". */
export function ConsumerBrand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className="h-9 w-9" />
      <span className="whitespace-nowrap font-pro text-xl font-extrabold leading-none text-foreground">
        ConX <span className="text-primary">Brasil</span>
        <span className="mt-1 block text-[10px] font-bold text-muted-foreground">EXPRESS<span className="max-[419px]:hidden"> · RASTREIO OFICIAL</span></span>
      </span>
    </span>
  );
}

export const CONSUMER_TRACK_INPUT_ID = "consumidor-busca";

/** Leva a pessoa até a busca do topo e já deixa o campo pronto para digitar. */
export function focusTrackSearch(): void {
  const field = document.getElementById(CONSUMER_TRACK_INPUT_ID);
  if (!field) return;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("rastrear")?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  field.focus({ preventScroll: true });
}
