import { cn } from "@/lib/utils";
import { STATUS_LABEL, type TicketStatus } from "@/lib/support";

/** Mesmo estilo das etiquetas de status do painel ("Enviado"). */
export const TicketStatusPill = ({ status }: { status: TicketStatus }) => (
  <span className={cn(
    "whitespace-nowrap rounded-sm px-2 py-1 text-[10px] font-bold",
    status === "closed" ? "bg-muted text-muted-foreground" : "bg-cobalt-soft text-primary",
  )}>
    {STATUS_LABEL[status]}
  </span>
);
