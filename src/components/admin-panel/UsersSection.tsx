import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatInt, type AdminData } from "@/lib/adminData";
import { Empty } from "./KpiCard";
import { UserDetail } from "./UserDetail";
import { UserFormDialog } from "./UserFormDialog";
import { UserRow } from "./UserRow";

type SortKey = "total" | "today" | "week" | "month" | "recent" | "name";
type StatusKey = "all" | "active" | "off";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "total", label: "Mais rastreios" }, { key: "today", label: "Mais hoje" }, { key: "week", label: "Mais em 7 dias" },
  { key: "month", label: "Mais em 30 dias" }, { key: "recent", label: "Envio mais recente" }, { key: "name", label: "Nome" },
];
const field = "h-11 rounded-xl border border-input bg-card text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

const Stat = ({ label, value }: { label: string; value: number }) => (
  <div className="min-w-0 rounded-xl bg-muted/50 px-3 py-2.5">
    <p className="font-pro text-lg font-extrabold tabular-nums">{formatInt(value)}</p>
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
  const status: StatusKey = params.get("f") === "active" ? "active" : params.get("f") === "off" ? "off" : "all";
  const patch = (key: string, value: string | null) => setParams((prev) => { const next = new URLSearchParams(prev); if (value) next.set(key, value); else next.delete(key); return next; });

  const all = useMemo(() => {
    const stats = new Map(data.storeStats.map((s) => [s.store_id, s]));
    return data.stores.map((s) => {
      const st = stats.get(s.id);
      return { ...s, total: st?.total ?? 0, today: st?.today ?? 0, week: st?.last_7_days ?? 0, month: st?.last_30_days ?? 0, lastOrderAt: st?.last_order_at ?? null };
    });
  }, [data]);
  const grand = all.reduce((sum, r) => sum + r.total, 0);
  const today = all.reduce((sum, r) => sum + r.today, 0);
  const active = all.filter((s) => !s.deleted_at).length;

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all
      .filter((s) => status === "all" || (status === "active") === !s.deleted_at)
      .filter((s) => !term || [s.name, s.contact_name, s.contact_email, s.phone].some((v) => v?.toLowerCase().includes(term)))
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "pt-BR")
        : sort === "recent" ? (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "")
        : (b[sort] - a[sort]) || a.name.localeCompare(b.name, "pt-BR"));
  }, [all, q, sort, status]);

  if (detail) return <UserDetail data={data} store={detail} onBack={() => patch("u", null)} />;
  const FILTERS: [StatusKey, string, number][] = [["all", "Todos", all.length], ["active", "Ativos", active], ["off", "Desativados", all.length - active]];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-pro text-lg font-extrabold">{formatInt(all.length)} {all.length === 1 ? "usuário" : "usuários"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Cada usuário tem uma chave de API para enviar os pedidos dele.</p>
          </div>
          <Button onClick={() => setCreating(true)} className="h-11 w-full sm:w-auto"><UserPlus />Emitir novo usuário</Button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Ativos" value={active} /><Stat label="Desativados" value={all.length - active} />
          <Stat label="Rastreios no total" value={grand} /><Stat label="Rastreios hoje" value={today} />
        </div>
      </div>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="flex gap-1.5 overflow-x-auto" role="group" aria-label="Filtrar usuários por situação">
          {FILTERS.map(([key, label, count]) => (
            <button key={key} type="button" onClick={() => patch("f", key === "all" ? null : key)} aria-pressed={status === key}
              className={cn("min-h-11 shrink-0 rounded-xl border px-3 text-xs font-bold", status === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
              {label} <span className="font-mono opacity-80">{formatInt(count)}</span>
            </button>
          ))}
        </div>
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou telefone" aria-label="Buscar usuário" className={cn(field, "w-full pl-9 pr-3")} />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar usuários" className={cn(field, "px-3 lg:w-52")}>
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      {rows.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-card"><Empty text={all.length ? "Nenhum usuário encontrado." : "Nenhum usuário ainda. Emita o primeiro para gerar a chave de API."} /></div> : (
        <ul className="space-y-3">
          {rows.map((r) => <li key={r.id}><UserRow row={r} share={grand ? Math.round((r.total / grand) * 100) : 0} onOpen={() => patch("u", r.id)} /></li>)}
        </ul>
      )}
      <UserFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
};
