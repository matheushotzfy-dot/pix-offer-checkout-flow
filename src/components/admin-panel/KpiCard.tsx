import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface KpiCardProps {
  label: string;
  value: string;
  hint?: string;
  Icon: LucideIcon;
  tone?: "primary" | "accent" | "warn" | "destructive";
}

const TONES: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/10 text-accent",
  warn: "bg-warn/10 text-warn",
  destructive: "bg-destructive/10 text-destructive",
};

export const KpiCard = ({ label, value, hint, Icon, tone = "primary" }: KpiCardProps) => (
  <div className="rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5">
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", TONES[tone])}>
        <Icon className="h-4 w-4" />
      </span>
    </div>
    <p className="mt-3 break-words font-pro text-[17px] font-extrabold tracking-tight sm:text-2xl">{value}</p>
    {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
  </div>
);

export const Panel = ({ title, action, children, className }: {
  title: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) => (
  <section className={cn("rounded-2xl border border-border bg-card shadow-paper", className)}>
    <header className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
      <h2 className="font-pro text-sm font-bold">{title}</h2>
      {action}
    </header>
    <div className="p-4 sm:p-5">{children}</div>
  </section>
);

export const StatusPill = ({ status }: { status: string }) => {
  const map: Record<string, string> = {
    paid: "bg-primary/10 text-primary", success: "bg-primary/10 text-primary", delivered: "bg-primary/10 text-primary",
    pending: "bg-warn/10 text-warn", posted: "bg-accent/10 text-accent", in_transit: "bg-accent/10 text-accent",
    error: "bg-destructive/10 text-destructive", failed: "bg-destructive/10 text-destructive",
    cancelled: "bg-muted text-muted-foreground", returned: "bg-muted text-muted-foreground",
  };
  const label: Record<string, string> = {
    paid: "Pago", success: "Sucesso", delivered: "Entregue", pending: "Pendente", posted: "Postado",
    in_transit: "Em trânsito", error: "Erro", failed: "Falhou", cancelled: "Cancelado", returned: "Reembolsado",
  };
  return (
    <span className={cn("inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold", map[status] ?? "bg-muted text-muted-foreground")}>
      {label[status] ?? status}
    </span>
  );
};

export const Empty = ({ text }: { text: string }) => (
  <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>
);
