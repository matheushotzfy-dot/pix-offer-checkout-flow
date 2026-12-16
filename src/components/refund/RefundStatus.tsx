import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, KeyRound, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PIX_KEY_LABELS, type PixKeyType, type RefundRequest } from "@/lib/refund";
import { RefundPixKeyForm } from "./RefundPixKeyForm";

export interface RefundStatusProps {
  request: RefundRequest; emailSent?: boolean;
  /** Pedido e prova da consulta: sem eles o formulário da chave PIX não aparece. */
  orderId?: string; proof?: string;
}

interface Copy { eyebrow: string; title: string; text: string; note?: string }
/** Texto de cada etapa do reembolso para o cliente. */
export function refundStatusCopy(request: RefundRequest): Copy {
  const paid = request.previous_status === "paid";
  if (request.needs_approval) return { eyebrow: "Aguardando aprovação da equipe", title: paid ? "Solicitação de reembolso emitida" : "Cancelamento registrado",
    text: paid ? "Seu reembolso será efetuado para a mesma conta utilizada no pagamento em até 10 dias úteis. Muito obrigado! 🙂" : "O pagamento desta compra não foi confirmado, por isso não há valor a devolver. Muito obrigado! 🙂",
    note: "Sua solicitação foi encaminhada à equipe para aprovação. A compra ainda não foi cancelada e nenhum valor foi devolvido." };
  if (request.status === "completed" || request.stage === "paid") return { eyebrow: "Pedido cancelado", title: paid ? "Reembolso efetuado com sucesso" : "Cancelamento concluído",
    text: paid ? "O valor da sua compra foi devolvido. Muito obrigado! 🙂" : "O atendimento registrou a conclusão da sua solicitação." };
  if (request.stage === "attempt_failed") return { eyebrow: "Tentativa de reembolso falhou", title: "Não conseguimos concluir o seu reembolso",
    text: "Motivo: o banco ou o recebedor é inválido ou recusou a transação. Cadastre uma nova chave PIX para enviarmos o reembolso do seu pedido. Pedimos desculpas pelo transtorno." };
  if (request.stage === "key_received") return { eyebrow: "Pedido cancelado", title: "Solicitação de reembolso emitida",
    text: "Seu reembolso será pago na nova chave PIX em até 10 dias úteis. Muito obrigado! 🙂", note: "A nova chave PIX foi registrada. A devolução do dinheiro será concluída pela nossa equipe." };
  return { eyebrow: "Pedido cancelado", title: paid ? "Solicitação de reembolso emitida" : "Cancelamento registrado",
    text: paid ? "Seu reembolso será efetuado para a mesma conta utilizada no pagamento em até 10 dias úteis. Muito obrigado! 🙂" : "O pagamento desta compra não foi confirmado, por isso não há valor a devolver. Muito obrigado! 🙂",
    note: "A solicitação foi registrada. A devolução do dinheiro será concluída pela nossa equipe." };
}

export function RefundStatus({ request: initial, emailSent, orderId, proof }: RefundStatusProps) {
  // Depois de cadastrar a chave, a tela volta para "reembolso emitido" sem nova consulta.
  const [request, setRequest] = useState(initial);
  const copy = refundStatusCopy(request);
  const failed = request.stage === "attempt_failed", done = request.status === "completed" || request.stage === "paid";
  const paid = request.previous_status === "paid", pendingApproval = request.needs_approval === true;
  const Icon = failed ? AlertTriangle : CheckCircle2;
  return <section aria-live="polite" className="py-7 text-center">
    <Icon className={failed ? "mx-auto h-14 w-14 text-destructive" : "mx-auto h-14 w-14 text-moss"} strokeWidth={1.5} />
    <p className={failed ? "mt-5 text-xs font-bold uppercase text-destructive" : "mt-5 text-xs font-bold uppercase text-moss"}>{copy.eyebrow}</p>
    <h2 className="mt-2 font-display text-2xl font-bold leading-snug">{copy.title}</h2>
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{copy.text}</p>
    {copy.note && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{copy.note}</p>}
    {failed && (orderId && proof
      ? <RefundPixKeyForm orderId={orderId} proof={proof} onSaved={setRequest} />
      : <p className="mt-4 text-sm font-semibold">Busque o pedido novamente para cadastrar a chave PIX.</p>)}
    <dl className="mt-6 space-y-3 rounded-lg border border-border bg-muted/50 p-4 text-left text-xs">
      <div className="flex items-start gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" /><div><dt className="text-muted-foreground">Protocolo</dt><dd className="mt-1 break-all font-mono">{request.id}</dd></div></div>
      {request.pix_key_masked && <div className="flex items-start gap-2"><KeyRound className="h-4 w-4 shrink-0 text-primary" /><div><dt className="text-muted-foreground">Chave PIX cadastrada ({PIX_KEY_LABELS[request.pix_key_type as PixKeyType] ?? "PIX"})</dt><dd className="mt-1 break-all font-mono">{request.pix_key_masked}</dd></div></div>}
      {!done && !failed && paid && <div className="flex items-start gap-2"><Clock className="h-4 w-4 shrink-0 text-primary" /><div><dt className="text-muted-foreground">Prazo para devolução</dt><dd className="mt-1 font-bold">Até {new Date(request.deadline_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</dd></div></div>}
    </dl>
    {!pendingApproval && emailSent !== undefined && <p className="mt-4 text-xs text-muted-foreground">{emailSent ? "Enviamos a confirmação ao e-mail cadastrado na compra." : "Sua solicitação está salva. O aviso por e-mail está pendente; o atendimento pode reenviá-lo."}</p>}
    <Button asChild variant="outline" className="mt-6"><Link to="/rastreio">Voltar para o rastreio</Link></Button>
  </section>;
}
