import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronRight, Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateTime, formatInt, formatPhone, type AdminData } from "@/lib/adminData";
import { Empty } from "./KpiCard";
import { UserAvatar } from "./UserAvatar";
import { UserDetail } from "./UserDetail";
import { UserFormDialog } from "./UserFormDialog";

type SortKey = "total" | "today" | "week" | "month" | "recent" | "name";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "total", label: "Mais rastreios" }, { key: "today", label: "Mais hoje" }, { key: "week", label: "Mais em 7 dias" },
  { key: "month", label: "Mais em 30 dias" }, { key: "recent", label: "Envio mais recente" }, { key: "name", label: "Nome" },
];
const field = "h-11 rounded-xl border border-input bg-card text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const Count = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <div className="min-w-0 text-center lg:text-right">
    <p className={cn("font-mono tabular-nums", strong ? "text-base font-extrabold text-foreground" : "text-sm font-semibold")}>{formatInt(value)}</p>
    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
  </div>
);

/** Usuários cadastrados pelo administrador, com a contagem de rastreios de cada um. */
export const UsersSection = ({ data }: { data: AdminData }) => {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("total");
  const [creating, setCreating] = useState(false);
  const detail = data.stores.find((s) => s.id === params.get("u")) ?? null;
  const open = (id: string | null) => setParams((prev) => { const next = new URLSearchParams(prev); if (id) next.set("u", id); else next.delete("u"); return next; });

  const rows = useMemo(() => {
    const stats = new Map(data.storeStats.map((s) => [s.store_id, s]));
    const term = q.trim().toLowerCase();
    return data.stores
      .filter((s) => !term || [s.name, s.contact_name, s.contact_email, s.phone].some((v) => v?.toLowerCase().includes(term)))
      .map((s) => {
        const st = stats.get(s.id);
        return { ...s, total: st?.total ?? 0, today: st?.today ?? 0, week: st?.last_7_days ?? 0, month: st?.last_30_days ?? 0, lastOrderAt: st?.last_order_at ?? null };
      })
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "pt-BR")
        : sort === "recent" ? (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "")
        : (b[sort] - a[sort]) || a.name.localeCompare(b.name, "pt-BR"));
  }, [data, q, sort]);

  if (detail) return <UserDetail data={data} store={detail} onBack={() => open(null)} />;
  const active = data.stores.filter((s) => !s.deleted_at).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-paper sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-pro text-lg font-extrabold">{formatInt(data.stores.length)} {data.stores.length === 1 ? "usuário" : "usuários"}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{formatInt(active)} ativo(s) · {formatInt(data.stores.length - active)} desativado(s). Cada usuário tem uma chave de API.</p>
        </div>
        <Button onClick={() => setCreating(true)} className="h-11 w-full sm:w-auto"><UserPlus />Emitir novo usuário</Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou telefone" aria-label="Buscar usuário" className={cn(field, "w-full pl-9 pr-3")} />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar usuários" className={cn(field, "px-3 sm:w-52")}>
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      {rows.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card"><Empty text={data.stores.length ? "Nenhum usuário encontrado." : "Nenhum usuário ainda. Emita o primeiro para gerar a chave de API."} /></div> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <div tabIndex={0} role="button" aria-label={`Abrir usuário ${r.name}`} onClick={() => open(r.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(r.id); } }}
                className="flex cursor-pointer flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-paper transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex-row lg:items-center lg:gap-6 lg:px-5">
                <div className="flex min-w-0 items-center gap-3 lg:w-[34%]">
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
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <UserFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
};
