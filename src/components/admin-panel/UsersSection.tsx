import { useMemo, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateTime, formatInt, formatPhone, type AdminData } from "@/lib/adminData";
import { Empty, Panel } from "./KpiCard";
import { UserFormDialog } from "./UserFormDialog";
import { UserDetailSheet } from "./UserDetailSheet";

type SortKey = "total" | "today" | "week" | "month" | "recent" | "name";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "total", label: "Mais rastreios" }, { key: "today", label: "Mais hoje" }, { key: "week", label: "Mais em 7 dias" },
  { key: "month", label: "Mais em 30 dias" }, { key: "recent", label: "Envio mais recente" }, { key: "name", label: "Nome" },
];
const HEAD = ["Usuário", "Contato", "Rastreios", "Hoje", "7 dias", "30 dias", "Entregues", "Reembolsados", "Último envio", "Situação"];
const num = "px-3 py-3 text-right font-mono";

/** Usuários cadastrados pelo administrador, com a contagem de rastreios de cada um. */
export const UsersSection = ({ data }: { data: AdminData }) => {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("total");
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const stats = new Map(data.storeStats.map((s) => [s.store_id, s]));
    const term = q.trim().toLowerCase();
    return data.stores
      .filter((s) => !term || [s.name, s.contact_name, s.contact_email, s.phone].some((v) => v?.toLowerCase().includes(term)))
      .map((s) => {
        const st = stats.get(s.id);
        return { ...s, total: st?.total ?? 0, today: st?.today ?? 0, week: st?.last_7_days ?? 0, month: st?.last_30_days ?? 0,
          delivered: st?.delivered ?? 0, refunded: st?.cancelled ?? 0, lastOrderAt: st?.last_order_at ?? null };
      })
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "pt-BR")
        : sort === "recent" ? (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "")
        : (b[sort] - a[sort]) || a.name.localeCompare(b.name, "pt-BR"));
  }, [data, q, sort]);
  const detail = data.stores.find((s) => s.id === detailId) ?? null;

  return (
    <Panel title={`Usuários (${rows.length})`} action={
      <div className="flex flex-wrap items-center justify-end gap-2">
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar usuários"
          className="h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar usuário" aria-label="Buscar usuário"
            className="h-8 w-44 rounded-lg border border-input bg-background pl-8 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
        <Button size="sm" onClick={() => setCreating(true)}><UserPlus />Emitir novo usuário</Button>
      </div>
    }>
      {rows.length === 0 ? <Empty text={data.stores.length ? "Nenhum usuário encontrado." : "Nenhum usuário ainda. Emita o primeiro para gerar a chave de API."} /> : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>{HEAD.map((h, i) => <th key={h} className={cn("px-3 py-2 first:pl-5 last:pr-5", i >= 2 && i <= 7 && "text-right")}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} tabIndex={0} role="button" aria-label={`Abrir usuário ${r.name}`} onClick={() => setDetailId(r.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDetailId(r.id); } }}
                  className={cn("cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none", r.deleted_at && "text-muted-foreground")}>
                  <td className="py-3 pl-5 pr-3"><p className="font-bold">{r.name}</p><p className="text-xs text-muted-foreground">{r.contact_name ?? "—"}</p></td>
                  <td className="px-3 py-3"><p>{r.contact_email ?? "—"}</p><p className="text-xs text-muted-foreground">{formatPhone(r.phone)}</p></td>
                  <td className={cn(num, "font-bold")}>{formatInt(r.total)}</td>
                  <td className={num}>{formatInt(r.today)}</td>
                  <td className={num}>{formatInt(r.week)}</td>
                  <td className={num}>{formatInt(r.month)}</td>
                  <td className={num}>{formatInt(r.delivered)}</td>
                  <td className={num}>{formatInt(r.refunded)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{r.lastOrderAt ? formatDateTime(r.lastOrderAt) : "—"}</td>
                  <td className="py-3 pl-3 pr-5"><span className={cn("inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold", r.deleted_at ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}>{r.deleted_at ? "Desativado" : "Ativo"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <UserFormDialog open={creating} onClose={() => setCreating(false)} />
      <UserDetailSheet data={data} store={detail} onClose={() => setDetailId(null)} />
    </Panel>
  );
};
