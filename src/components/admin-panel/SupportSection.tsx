import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, LifeBuoy, Loader2, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import type { AdminData } from "@/lib/adminData";
import type { SupportTicket, TicketStatus } from "@/lib/support";
import { TicketStatusPill } from "@/components/support/TicketStatusPill";
import { TicketThread } from "@/components/support/TicketThread";
import { useTickets } from "@/components/support/useTickets";

type FilterKey = TicketStatus | "all";
const FILTERS: [FilterKey, string][] = [["open", "Abertos"], ["answered", "Respondidos"], ["closed", "Fechados"], ["all", "Todos"]];

const OwnerEmail = ({ storeId }: { storeId: string }) => {
  const { data } = useQuery({
    queryKey: ["support-owner", storeId],
    staleTime: 600_000,
    queryFn: async () => {
      const { data } = await supabase.functions.invoke<{ email: string | null }>("admin-credits", { body: { action: "owner_email", store_id: storeId } });
      return data?.email ?? null;
    },
  });
  return <span>{data ?? "…"}</span>;
};

const Detail = ({ ticket, storeName, userId, onBack }: { ticket: SupportTicket; storeName: string; userId: string; onBack: () => void }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const setStatus = async (status: TicketStatus) => {
    setBusy(true);
    const { error } = await supabase.from("support_tickets").update({ status, updated_at: new Date().toISOString() }).eq("id", ticket.id);
    setBusy(false);
    if (error) { toast({ title: "Não foi possível atualizar", variant: "destructive" }); return; }
    toast({ title: status === "closed" ? "Chamado fechado" : "Chamado reaberto" });
    await qc.invalidateQueries({ queryKey: ["support-tickets"] });
  };
  return (
    <div className="flex h-[calc(100vh-13rem)] min-h-[520px] flex-col rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-3 border-b border-border pb-4">
        <Button variant="ghost" size="icon" onClick={onBack} className="lg:hidden" aria-label="Voltar"><ArrowLeft className="h-4 w-4" /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-pro text-lg font-bold">{ticket.title}</p>
          <p className="text-xs text-muted-foreground"><span className="font-bold text-foreground">{storeName}</span> · <OwnerEmail storeId={ticket.store_id} /> · aberto em {new Date(ticket.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
        </div>
        <TicketStatusPill status={ticket.status} />
        {ticket.status === "closed" ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setStatus("open")} className="gap-1.5"><RotateCcw className="h-3.5 w-3.5" /> Reabrir</Button>
        ) : (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setStatus("closed")} className="gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Fechar</Button>
        )}
      </div>
      <TicketThread ticket={ticket} viewer="admin" userId={userId} />
    </div>
  );
};

export const SupportSection = ({ data, userId }: { data: AdminData; userId: string }) => {
  const tickets = useTickets(userId, "all");
  const [f, setF] = useState<FilterKey>("open");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const names = useMemo(() => new Map(data.stores.map((s) => [s.id, s.name])), [data.stores]);
  const term = q.trim().toLowerCase();
  const rows = (tickets.data ?? []).filter((t) => (f === "all" || t.status === f)
    && (!term || t.title.toLowerCase().includes(term) || (names.get(t.store_id) ?? "").toLowerCase().includes(term)));
  const selected = tickets.data?.find((t) => t.id === sel) ?? null;
  const count = (k: FilterKey) => (tickets.data ?? []).filter((t) => k === "all" || t.status === k).length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
      <div className={cn("space-y-3", selected && "hidden lg:block")}>
        <div className="grid grid-cols-4 gap-1 rounded-md border border-border bg-card p-1">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setF(k)} className={cn("whitespace-nowrap rounded-lg px-1 py-1.5 text-[11px] font-bold", f === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {l} <span className="opacity-70 tabular-nums">{count(k)}</span>
            </button>
          ))}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título ou conta"
          className="h-10 w-full rounded-md border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
        <div className="overflow-hidden rounded-md border border-border bg-card">
          {tickets.isPending ? <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
            : tickets.isError ? <p className="p-5 text-sm text-destructive">Não foi possível carregar os chamados.</p>
            : rows.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">Nenhum chamado aqui.</p>
            : <ul className="max-h-[calc(100vh-20rem)] divide-y divide-border overflow-y-auto">
              {rows.map((t) => (
                <li key={t.id}>
                  <button onClick={() => setSel(t.id)} className={cn("w-full px-4 py-3 text-left transition-colors hover:bg-muted/40", sel === t.id && "bg-primary/5")}>
                    <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-bold">{t.title}</p><TicketStatusPill status={t.status} /></div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{names.get(t.store_id) ?? "—"} · {new Date(t.last_message_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
                  </button>
                </li>
              ))}
            </ul>}
        </div>
      </div>
      <div className={cn(!selected && "hidden lg:block")}>
        {selected ? <Detail key={selected.id} ticket={selected} storeName={names.get(selected.store_id) ?? "—"} userId={userId} onBack={() => setSel(null)} />
          : <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border text-center">
            <LifeBuoy className="h-8 w-8 text-primary" /><p className="text-sm text-muted-foreground">Selecione um chamado para ver a conversa.</p>
          </div>}
      </div>
    </div>
  );
};
