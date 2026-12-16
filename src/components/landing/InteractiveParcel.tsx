import type { ComponentProps } from "react";
import { Check, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import logo from "@/assets/conx-logo.png";

export interface InteractiveParcelProps extends ComponentProps<"div"> {}

/** Technological hero emblem built from the brand logo: rings, orbits and a light core. */
export function InteractiveParcel({ className, ...props }: InteractiveParcelProps) {
  return (
    <div {...props} className={cn("parcel-stage parcel-three tech-emblem", className)} role="img" aria-label="Logo conX API conectando pedidos">
      <div className="tech-grid" aria-hidden="true" />
      <div className="tech-glow" aria-hidden="true" />
      <div className="tech-ring tech-ring-1" aria-hidden="true"><span /></div>
      <div className="tech-ring tech-ring-2" aria-hidden="true"><span /></div>
      <div className="tech-ring tech-ring-3" aria-hidden="true" />
      <div className="tech-core" aria-hidden="true">
        <img src={logo} alt="" width={128} height={128} />
        <div className="tech-scan" />
      </div>
      <div className="parcel-status parcel-status-origin"><span className="parcel-status-check"><Check size={14} /></span><span><small>INTEGRAÇÃO</small>Pedido conectado</span></div>
      <div className="parcel-status parcel-status-destination"><span className="parcel-status-check"><Link2 size={14} /></span><span><small>RASTREIO</small>Link de rastreio gerado</span></div>
    </div>
  );
}
