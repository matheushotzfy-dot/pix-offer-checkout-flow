import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { refundCall, reasonLabels } from "@/lib/refund";
import { formatBRL } from "@/data/product";
import type { AdminRefundRow } from "./RefundRequestCard";

export interface RefundApprovalCardProps { row: AdminRefundRow; onUpdated: () => void }
export function RefundApprovalCard({ row, onUpdated }: RefundApprovalCardProps) {
  const [confirmed, setConfirmed] = useState(false);
  const approve = useMutation({ mutationFn: () => refundCall({ action: "approve", intake_id: row.id, confirmed }), onSuccess: onUpdated });
  return <article className="space-y-4 rounded-lg border border-border bg-card p-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-display font-bold">#{row.order_id.slice(0, 8).toUpperCase()} · {row.orders.customer_name}</h3><p className="mt-1 break-all text-xs text-muted-foreground">{row.orders.customer_email} · CPF {row.orders.customer_cpf}</p></div><span className="text-xs font-bold text-primary">Aguardando aprovação</span></header>
    <div className="grid gap-3 text-sm sm:grid-cols-2"><p>{reasonLabels[row.reason] ?? row.reason}</p><p className="font-bold">{formatBRL(row.orders.amount_cents)}</p></div>
    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{row.details}</p>
    <p className="text-xs text-muted-foreground">Prazo: {new Date(row.deadline_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · A compra permanece ativa até a aprovação.</p>
    <p className="break-all text-xs text-muted-foreground">Protocolo: {row.id}</p>
    <div className="flex items-start gap-2 text-sm"><Checkbox id={`approve-${row.id}`} checked={confirmed} onCheckedChange={value => setConfirmed(value === true)} /><label htmlFor={`approve-${row.id}`}>Entrei em contato com o comprador e confirmei que deseja o cancelamento e reembolso.</label></div>
    <Button disabled={!confirmed || approve.isPending} onClick={() => approve.mutate()}>{approve.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}Aprovar solicitação</Button>
    {approve.error && <p role="alert" className="text-sm text-destructive">{approve.error.message}</p>}
  </article>;
}