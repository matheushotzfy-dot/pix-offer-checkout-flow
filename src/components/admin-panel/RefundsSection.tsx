import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatInt, type AdminData } from "@/lib/adminData";
import { REFUND_STAGES, useAdminRefunds, useRefundCounts } from "@/lib/adminRefunds";
import type { RefundStage } from "@/lib/refund";
import { RefundApprovalCard } from "@/components/admin/RefundApprovalCard";
import type { AdminRefundRow } from "@/components/admin/RefundRequestCard";
import { Empty } from "./KpiCard";
import { RefundRow } from "./RefundRow";

const field = "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Solicitações de clientes que ainda aguardam a aprovação da equipe. */
const useIntakes = () =>
  useQuery({
    queryKey: ["admin-refunds", "intakes"],
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("refund_intakes")
        .select("*,orders!inner(id,status,customer_name,customer_email,customer_cpf,amount_cents,gateway,provider_order_id,created_at)")
        .eq("status", "requested").in("orders.status", ["paid", "waiting_payment", "pending"]).order("created_at", { ascending: false }).limit(200);
      if (error) throw new Error("Não foi possível carregar as solicitações para aprovação.");
      return data as unknown as AdminRefundRow[];
    },
  });

/** Página de reembolsos: todos os pedidos de reembolso com código de rastreio, etapa e chave PIX. */
export const RefundsSection = ({ data }: { data: AdminData }) => {
  const [stage, setStage] = useState<RefundStage | "">("");
  const [storeId, setStoreId] = useState("");
  const [q, setQ] = useState("");
  const counts = useRefundCounts();
  const intakes = useIntakes();
  const refunds = useAdminRefunds({ stage: stage || null, storeId: storeId || null, term: q.trim() });
  const rows = refunds.data?.pages.flat() ?? [];
  const names = useMemo(() => new Map(data.stores.map((s) => [s.id, s.name])), [data.stores]);
  const c = counts.data;
  const cards: [RefundStage, string, number, string][] = [
    ["awaiting_payment", "A pagar", c?.awaiting_payment ?? 0, `${formatInt(c?.due_today ?? 0)} vencem hoje`],
    ["attempt_failed", "Aguardando chave", c?.attempt_failed ?? 0, "cliente vê a tentativa falha"],
    ["key_received", "Chave recebida", c?.key_received ?? 0, "pagar na nova chave PIX"],
    ["paid", "Pagos", c?.paid ?? 0, "por vocês ou automaticamente"],
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {cards.map(([key, label, total, hint]) => (
          <button key={key} onClick={() => setStage(stage === key ? "" : key)} aria-pressed={stage === key}
            className={cn("rounded-2xl border bg-card p-4 text-left sm:p-5 shadow-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", stage === key ? "border-primary" : "border-border")}>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="mt-2 font-pro text-2xl font-extrabold tabular-nums">{counts.isPending ? "…" : formatInt(total)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          </button>
        ))}
      </div>

      {Boolean(intakes.data?.length) && (
        <section className="space-y-4">
          <h2 className="font-pro text-sm font-bold">Solicitações de clientes para aprovar ({intakes.data!.length})</h2>
          {intakes.data!.map((row) => <RefundApprovalCard key={row.id} row={row} onUpdated={() => { void intakes.refetch(); void refunds.refetch(); void counts.refetch(); }} />)}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-pro text-sm font-bold">Reembolsos emitidos</h2>
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3 lg:w-auto">
            <select value={stage} onChange={(e) => setStage(e.target.value as RefundStage | "")} aria-label="Filtrar por etapa" className={field}>
              {REFUND_STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="Filtrar por usuário" className={field}>
              <option value="">Todos os usuários</option>
              {data.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, cliente ou CPF" aria-label="Buscar reembolso" className={cn(field, "px-3 lg:w-56")} />
          </div>
        </div>
        {refunds.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os reembolsos. Tente atualizar.</p>
          : refunds.isPending ? <div className="h-32 animate-pulse rounded-2xl bg-card" />
          : rows.length === 0 ? <Empty text="Nenhum reembolso encontrado." />
          : rows.map((r) => <RefundRow key={r.id} refund={r} storeName={(r.store_id && names.get(r.store_id)) ?? "Pedido da loja antiga"} />)}
        {refunds.hasNextPage && (
          <div className="flex justify-center">
            <Button variant="outline" size="sm" disabled={refunds.isFetchingNextPage} onClick={() => void refunds.fetchNextPage()}>
              {refunds.isFetchingNextPage && <Loader2 className="animate-spin" />}Carregar mais reembolsos
            </Button>
          </div>
        )}
      </section>
    </div>
  );
};
