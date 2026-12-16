import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { RefundRequest } from "@/lib/refund";
export interface RefundStatusProps { request: RefundRequest; emailSent?: boolean }
export function RefundStatus({ request, emailSent }: RefundStatusProps) {
  const paid = request.previous_status === "paid", completed = request.status === "completed", pendingApproval = request.needs_approval === true;
  return <section aria-live="polite" className="py-7 text-center">
    <CheckCircle2 className="mx-auto h-14 w-14 text-moss" strokeWidth={1.5} />
    <p className="mt-5 text-xs font-bold uppercase text-moss">{pendingApproval ? "Aguardando aprovação da equipe" : "Pedido cancelado"}</p>
    <h2 className="mt-2 font-display text-2xl font-bold leading-snug">{completed ? paid ? "Reembolso concluído" : "Cancelamento concluído" : paid ? "Solicitação de reembolso emitida" : "Cancelamento registrado"}</h2>
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{completed ? "O atendimento registrou a conclusão da sua solicitação." : paid ? "Seu reembolso será efetuado para a mesma conta utilizada no pagamento em até 10 dias úteis. Muito obrigado! 🙂" : "O pagamento desta compra não foi confirmado, por isso não há valor a devolver. Muito obrigado! 🙂"}</p>
    {!completed && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{pendingApproval ? "Sua solicitação foi encaminhada à equipe para aprovação. A compra ainda não foi cancelada e nenhum valor foi devolvido." : "A solicitação foi registrada. A devolução do dinheiro será concluída pela nossa equipe."}</p>}
    <dl className="mt-6 space-y-3 rounded-lg border border-border bg-muted/50 p-4 text-left text-xs">
      <div className="flex items-start gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" /><div><dt className="text-muted-foreground">Protocolo</dt><dd className="mt-1 break-all font-mono">{request.id}</dd></div></div>
      {!completed && paid && <div className="flex items-start gap-2"><Clock className="h-4 w-4 shrink-0 text-primary" /><div><dt className="text-muted-foreground">Prazo para devolução</dt><dd className="mt-1 font-bold">Até {new Date(request.deadline_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</dd></div></div>}
    </dl>
    {!pendingApproval && emailSent !== undefined && <p className="mt-4 text-xs text-muted-foreground">{emailSent ? "Enviamos a confirmação ao e-mail cadastrado na compra." : "Sua solicitação está salva. O aviso por e-mail está pendente; o atendimento pode reenviá-lo."}</p>}
    <Button asChild variant="outline" className="mt-6"><Link to="/">Voltar para o início</Link></Button>
  </section>;
}