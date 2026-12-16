import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Search, SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, formatDateTime, formatInt, type AdminData, type AdminStore } from "@/lib/adminData";
import { Empty, Panel } from "./KpiCard";
import { StoreDetailSheet } from "./StoreDetailSheet";

export const StoresSection = ({ data }: { data: AdminData }) => {
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<AdminStore | null>(null);
  const [detail, setDetail] = useState<AdminStore | null>(null);

  const rows = useMemo(() => {
    const bal = new Map(data.wallets.map((w) => [w.store_id, w.balance]));
    const ships = new Map<string, number>();
    data.shipments.forEach((s) => ships.set(s.store_id, (ships.get(s.store_id) ?? 0) + 1));
    const spent = new Map<string, number>();
    data.purchases.filter((p) => p.status === "paid").forEach((p) => spent.set(p.store_id, (spent.get(p.store_id) ?? 0) + p.amount_cents));
    const term = q.trim().toLowerCase();
    return data.stores
      .filter((s) => !term || s.name.toLowerCase().includes(term))
      .map((s) => ({ ...s, balance: bal.get(s.id) ?? 0, shipments: ships.get(s.id) ?? 0, spent: spent.get(s.id) ?? 0 }));
  }, [data, q]);

  return (
    <Panel
      title={`Contas (${rows.length})`}
      action={
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar conta"
            className="h-8 w-44 rounded-lg border border-input bg-background pl-8 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
      }
    >
      {rows.length === 0 ? <Empty text="Nenhuma conta encontrada." /> : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="px-5 py-2">Conta</th><th className="px-3 py-2">Criada</th><th className="px-3 py-2 text-right">Saldo</th><th className="px-3 py-2 text-right">Rastreios</th><th className="px-3 py-2 text-right">Gasto</th><th className="px-5 py-2" /></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} tabIndex={0} role="button" aria-label={`Ver detalhes de ${r.name}`} onClick={() => setDetail(r)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDetail(r); } }} className="cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none">
                  <td className="px-5 py-3 font-bold">{r.name}</td>
                  <td className="px-3 py-3 text-muted-foreground">{formatDateTime(r.created_at)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatInt(r.balance)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatInt(r.shipments)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatBRL(r.spent)}</td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={(e) => { e.stopPropagation(); setTarget(r); }} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-bold hover:bg-muted">
                      <SlidersHorizontal className="h-3.5 w-3.5" /> Créditos
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <StoreDetailSheet data={data} store={detail} onClose={() => setDetail(null)} onAdjust={setTarget} />
      <AdjustDialog store={target} onClose={() => setTarget(null)} />
    </Panel>
  );
};

const AdjustDialog = ({ store, onClose }: { store: AdminStore | null; onClose: () => void }) => {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const qc = useQueryClient();

  const submit = async (sign: 1 | -1) => {
    const n = Number(amount);
    if (!store || !Number.isSafeInteger(n) || n <= 0 || n > 1_000_000) {
      toast({ title: "Informe uma quantidade válida", variant: "destructive" });
      return;
    }
    setBusy(true);
    let data: { error?: string } | null = null;
    let error: Error | null = null;
    try {
      const res = await supabase.functions.invoke("admin-credits", {
        body: { store_id: store.id, amount: n * sign, note: note.trim() || undefined },
      });
      data = res.data; error = res.error;
    } catch (e) {
      error = e instanceof Error ? e : new Error("falha de rede");
    } finally {
      setBusy(false);
    }
    if (error || data?.error) {
      toast({ title: "Não foi possível ajustar", description: String(data?.error ?? error?.message), variant: "destructive" });
      return;
    }
    toast({ title: sign > 0 ? `${n} créditos adicionados` : `${n} créditos removidos` });
    setAmount(""); setNote("");
    await qc.invalidateQueries({ queryKey: ["admin-data"] });
    onClose();
  };

  return (
    <Dialog open={!!store} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="theme-pro border-border">
        <DialogHeader><DialogTitle className="font-pro">Ajustar créditos · {store?.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <input type="number" min={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Quantidade"
            className="h-11 w-full rounded-xl border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Motivo (opcional)"
            className="h-11 w-full rounded-xl border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button disabled={busy} onClick={() => submit(-1)} className="h-11 rounded-xl border border-border font-bold hover:bg-muted disabled:opacity-50">Remover</button>
            <button disabled={busy} onClick={() => submit(1)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Adicionar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
