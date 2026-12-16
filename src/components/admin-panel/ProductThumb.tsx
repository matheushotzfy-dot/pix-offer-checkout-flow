import { useState } from "react";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ProductThumbProps { src?: string | null; alt: string; className?: string }

/** Foto do produto enviada pela loja; mostra um ícone quando não há foto ou ela não carrega. */
export const ProductThumb = ({ src, alt, className }: ProductThumbProps) => {
  const [failed, setFailed] = useState(false);
  const box = cn("flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted", className);
  if (!src || failed) return <span className={box} role="img" aria-label={`${alt} (sem foto)`}><Package className="h-5 w-5 text-muted-foreground" aria-hidden /></span>;
  return (
    <span className={box}>
      <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" width={56} height={56}
        onError={() => setFailed(true)} className="h-full w-full object-cover" />
    </span>
  );
};
