import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, RotateCcw, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { RefundRequestCard, type AdminRefundRow } from "./RefundRequestCard";
import { RefundApprovalCard } from "./RefundApprovalCard";
export default function RefundsTab() {
  const [filter, setFilter] = useState<"pending" | "completed">("pending");
  const query = useQuery({ queryKey: ["admin-refunds", filter], queryFn: async () => {
    let request = supabase.from("refund_requests").select("*,orders!inner(id,customer_name,customer_email,customer_cpf,amount_cents,gateway,provider_order_id,created_at)").order("created_at", { ascending: false }).limit(200);
    request = filter === "completed" ? request.eq("status", "completed") : request.neq("status", "completed");
    const { data, error } = await request;
    if (error) throw new Error("Não foi possível carregar as solicitações.");
    const { data: intakes, error: intakeError } = filter === "pending"
      ? await supabase.from("refund_intakes").select("*,orders!inner(id,status,customer_name,customer_email,customer_cpf,amount_cents,gateway,provider_order_id,created_at)").eq("status", "requested").in("orders.status", ["paid", "waiting_payment", "pending"]).order("created_at", { ascending: false }).limit(200)
      : { data: [], error: null };
    if (intakeError) throw new Error("Não foi possível carregar as solicitações para aprovação.");
    return { refunds: data as unknown as AdminRefundRow[], intakes: intakes as unknown as AdminRefundRow[] };
  }, staleTime: 15000 });
  return <section className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-xl font-bold">Cancelamentos e reembolsos</h2><p className="mt-2 text-sm text-muted-foreground">Solicitações para aprovação e devoluções em até 10 dias úteis</p></div><Button variant="outline" size="icon" title="Atualizar solicitações" aria-label="Atualizar solicitações" onClick={() => void query.refetch()}><RefreshCw /></Button></header>
    <div className="flex gap-2"><Button variant={filter === "pending" ? "default" : "outline"} onClick={() => setFilter("pending")}>Pendentes</Button><Button variant={filter === "completed" ? "default" : "outline"} onClick={() => setFilter("completed")}>Concluídos</Button></div>
    {query.isPending && <div role="status" className="flex gap-2 py-8"><Loader2 className="animate-spin" />Carregando solicitações…</div>}
    {query.error && <p role="alert" className="text-destructive">{query.error.message}</p>}
    {query.data && query.data.refunds.length + query.data.intakes.length === 0 && <div className="py-12 text-center text-muted-foreground"><RotateCcw className="mx-auto mb-4 h-8 w-8" /><p>Nenhuma solicitação {filter === "pending" ? "pendente" : "concluída"}.</p></div>}
    {Boolean(query.data?.intakes.length) && <div className="space-y-4"><h3 className="font-display font-bold">Aprovar solicitações</h3>{query.data?.intakes.map(row => <RefundApprovalCard key={row.id} row={row} onUpdated={() => void query.refetch()} />)}</div>}
    <div className="space-y-4">{Boolean(query.data?.refunds.length) && <h3 className="font-display font-bold">{filter === "completed" ? "Devoluções concluídas" : "Devoluções para realizar"}</h3>}{query.data?.refunds.map(row => <RefundRequestCard key={row.id} row={row} onUpdated={() => void query.refetch()} />)}</div>
  </section>;
}