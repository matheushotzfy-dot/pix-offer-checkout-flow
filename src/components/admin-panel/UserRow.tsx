import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateTime, formatInt, formatPhone, type AdminStore } from "@/lib/adminData";
import { UserAvatar } from "./UserAvatar";

export interface UserRowData extends AdminStore { total: number; today: number; week: number; month: number; lastOrderAt: string | null }
export interface UserRowProps { row: UserRowData; share: number; onOpen: () => void }

const Count = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <div className="min-w-0 text-center">
    <p className={cn("font-mono text-sm tabular-nums", strong ? "font-extrabold text-primary" : "font-semibold")}>{formatInt(value)}</p>
    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
  </div>
);

/** Cartão de um usuário na lista: contato, contagens e a fatia dele no total de rastreios. */
export const UserRow = ({ row: r, share, onOpen }: UserRowProps) => (
  <div tabIndex={0} role="button" aria-label={`Abrir usuário ${r.name}`} onClick={onOpen}
    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
    className="group cursor-pointer rounded-2xl border border-border bg-card p-4 shadow-paper transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-5">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
      <div className="flex min-w-0 items-center gap-3 lg:w-[30%]">
        <UserAvatar name={r.name} inactive={Boolean(r.deleted_at)} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-pro text-sm font-extrabold">{r.name}</p>
          <p className="truncate text-xs text-muted-foreground">{r.contact_name ?? "Sem nome pessoal"}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", r.deleted_at ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}>{r.deleted_at ? "Desativado" : "Ativo"}</span>
      </div>
      <div className="min-w-0 text-xs lg:w-[22%]">
        <p className="truncate text-foreground">{r.contact_email ?? "sem e-mail"}</p>
        <p className="truncate text-muted-foreground">{formatPhone(r.phone)}</p>
      </div>
      <div className="grid flex-1 grid-cols-4 gap-2 rounded-xl bg-muted/50 px-2 py-3 lg:bg-transparent lg:p-0">
        <Count label="Rastreios" value={r.total} strong /><Count label="Hoje" value={r.today} /><Count label="7 dias" value={r.week} /><Count label="30 dias" value={r.month} />
      </div>
      <div className="flex items-center justify-between gap-3 lg:w-36 lg:justify-end">
        <p className="text-xs text-muted-foreground lg:text-right">{r.lastOrderAt ? <>Último envio<br className="hidden lg:block" /> {formatDateTime(r.lastOrderAt)}</> : "Sem envios"}</p>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
    </div>
    <div className="mt-3 flex items-center gap-3">
      <progress value={share} max={100} aria-label={`Fatia de ${r.name} no total de rastreios`}
        className="h-1.5 flex-1 appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary" />
      <span className="w-24 shrink-0 text-right text-[11px] text-muted-foreground">{share}% do total</span>
    </div>
  </div>
);
