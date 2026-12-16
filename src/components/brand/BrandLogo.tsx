import logo from "@/assets/conx-logo.png";
import { cn } from "@/lib/utils";

/** Marca oficial: ícone da caixa + nome "conX API". */
export const BrandMark = ({ className }: { className?: string }) => (
  <img src={logo} alt="" aria-hidden width={128} height={128} className={cn("h-7 w-7 shrink-0 object-contain", className)} />
);

export const BrandName = ({ className }: { className?: string }) => (
  <span className={cn("font-pro font-extrabold tracking-normal", className)}>conX <span className="text-primary">API</span></span>
);
