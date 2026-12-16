import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { refundCall, reasonLabels, type RefundPurchase } from "@/lib/refund";
import { RefundProducts } from "@/components/refund/RefundProducts";
import { cn } from "@/lib/utils";
export interface AdminRefundRow {
  id: string; order_id: string; status: string; reason: string; details: string; request_type: string; created_at: string; deadline_at: string; previous_status: string; email_sent_at: string | null; refund_reference: string | null;
  orders: { id: string; customer_name: string; customer_email: string; customer_cpf: string; amount_cents: number; gateway: string | null; provider_order_id: string | null; created_at: string };
}
export interface RefundRequestCardProps { row: AdminRefundRow; onUpdated: () => void }
export function RefundRequestCard({ row, onUpdated }: RefundRequestCardProps) {
  const [open, setOpen] = useState(false), [reference, setReference] = useState(""), [confirmed, setConfirmed] = useState(false);
  const details = useMutation({ mutationFn: () => refundCall<{ purchases: RefundPurchase[] }>({ action: "lookup", query: row.order_id }) });
  const complete = useMutation({ mutationFn: () => refundCall({ action: "complete", request_id: row.id, reference, confirmed }), onSuccess: () => { setOpen(false); onUpdated(); } });
  const email = useMutation({ mutationFn: () => refundCall<{ email_sent: boolean }>({ action: "retry_email", request_id: row.id }), onSuccess: onUpdated });
  const paid = row.previous_status === "paid", done = row.status === "completed", code = row.order_id.slice(0, 8).toUpperCase();
  const overdue = !done && new Date(row.deadline_at).getTime() < Date.now();
  return <article className="space-y-4 rounded-lg border border-border bg-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-display font-bold">#{code} · {row.orders.customer_name}</h3><p className="mt-1 break-all text-xs text-muted-foreground">{row.orders.customer_email} · CPF {row.orders.customer_cpf}</p></div><span className={cn("text-xs font-bold", done ? "text-moss" : overdue ? "text-destructive" : "text-primary")}>{done ? "Concluído" : overdue ? "Prazo vencido" : "Aguardando atendimento"}</span></div>
    <div className="grid gap-3 text-sm sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Motivo</p><p className="mt-1 font-medium">{reasonLabels[row.reason] ?? row.reason}</p></div><div><p className="text-xs text-muted-foreground">Prazo</p><p className="mt-1 font-medium">{new Date(row.deadline_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p></div></div>
    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{row.details}</p>
    <p className="break-all text-xs text-muted-foreground">Protocolo: {row.id}</p>
    <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" asChild><a href={`/reembolso/${code}`} target="_blank" rel="noopener noreferrer"><ExternalLink />Ver produtos</a></Button>
      {!row.email_sent_at && <Button variant="outline" size="sm" onClick={() => email.mutate()} disabled={email.isPending}>{email.isPending ? <Loader2 className="animate-spin" /> : <Mail />}Reenviar confirmação</Button>}
      {!done && <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) details.mutate(); }}><DialogTrigger asChild><Button size="sm"><CheckCircle2 />{paid ? "Registrar devolução" : "Concluir cancelamento"}</Button></DialogTrigger><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{paid ? "Registrar devolução realizada" : "Concluir cancelamento sem pagamento"}</DialogTitle></DialogHeader>
        {details.isPending && <Loader2 className="animate-spin" />}{details.data?.purchases[0] && <RefundProducts purchase={details.data.purchases[0]} />}
        <p className="text-sm leading-relaxed text-muted-foreground">{paid ? "Faça a devolução na plataforma de pagamento utilizada na compra. Este botão apenas registra a devolução já realizada; não transfere dinheiro." : "Confira na plataforma de pagamento que nenhum valor foi recebido antes de concluir."}</p>
        <p className="break-all text-xs text-muted-foreground">Pagamento: {row.orders.gateway ?? "Não informado"} · Referência: {row.orders.provider_order_id ?? "Não informada"}</p>
        <label className="space-y-2 text-sm">Referência do comprovante ou atendimento<Input value={reference} onChange={e => setReference(e.target.value)} minLength={3} maxLength={200} placeholder="ID da devolução ou referência do atendimento" /></label>
        <div className="flex items-start gap-2 text-sm"><Checkbox id={`confirm-${row.id}`} checked={confirmed} onCheckedChange={v => setConfirmed(v === true)} /><label htmlFor={`confirm-${row.id}`}>{paid ? "Confirmo que devolvi o dinheiro para a mesma conta do pagamento." : "Confirmei que não houve pagamento a devolver."}</label></div>
        {complete.error && <p role="alert" className="text-sm text-destructive">{complete.error.message}</p>}
        <Button disabled={!confirmed || reference.trim().length < 3 || complete.isPending || details.isPending || !details.data?.purchases[0]} onClick={() => complete.mutate()}>{complete.isPending && <Loader2 className="animate-spin" />}Confirmar registro</Button>
      </DialogContent></Dialog>}
    </div>
    {done && <p className="text-xs text-muted-foreground">Referência registrada: {row.refund_reference}</p>}
    {(email.error || email.data?.email_sent === false) && <p role="alert" className="text-xs text-destructive">O aviso não foi enviado. Tente novamente.</p>}
  </article>;
}