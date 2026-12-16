import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Hand, KeyRound, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ORDER_QUERY_KEYS, formatBRL } from "@/lib/adminData";
import type { AdminRefund } from "@/lib/adminRefunds";

const fail = (e: Error) => toast.error(e.message.includes("Acesso negado") ? "Acesso restrito ao administrador." : "Não foi possível concluir. Atualize a lista e tente de novo.");

/** Ações da equipe em um reembolso: marcar pago, segurar a conclusão automática e pedir outra chave. */
export const RefundActions = ({ refund }: { refund: AdminRefund }) => {
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState("");
  const qc = useQueryClient();
  const refresh = async (message: string) => { toast.success(message); await Promise.all(ORDER_QUERY_KEYS.map((key) => qc.invalidateQueries({ queryKey: [key] }))); };
  const pay = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_mark_refund_paid", { p_request_id: refund.id, p_reference: reference.trim() || undefined });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setOpen(false); setReference(""); await refresh(`Reembolso do envio ${refund.tracking_code} marcado como pago.`); },
    onError: fail,
  });
  const hold = useMutation({
    mutationFn: async (value: boolean) => {
      const { error } = await supabase.rpc("admin_refund_hold", { p_request_id: refund.id, p_hold: value });
      if (error) throw new Error(error.message);
      return value;
    },
    onSuccess: (value) => refresh(value ? "Conclusão automática segurada até vocês marcarem como pago." : "Conclusão automática liberada: a equipe tem 2 dias úteis."),
    onError: fail,
  });
  const reset = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_reset_refund_pix_key", { p_request_id: refund.id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => refresh("Chave apagada. O cliente volta a ver o pedido de nova chave PIX."),
    onError: fail,
  });
  if (refund.stage === "paid") return null;
  const hasKey = Boolean(refund.pix_key);
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => setOpen(true)} aria-label={`Reembolso pago do envio ${refund.tracking_code}`}><CheckCircle2 />Reembolso pago</Button>
      {hasKey && <Button variant="outline" size="sm" disabled={hold.isPending} onClick={() => hold.mutate(!refund.auto_complete_hold)}>
        {hold.isPending ? <Loader2 className="animate-spin" /> : refund.auto_complete_hold ? <Play /> : <Hand />}{refund.auto_complete_hold ? "Liberar conclusão automática" : "Ainda não pago"}
      </Button>}
      {hasKey && <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={reset.isPending}>{reset.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}Pedir outra chave</Button></AlertDialogTrigger>
        <AlertDialogContent className="theme-pro platform-shell border-border">
          <AlertDialogHeader><AlertDialogTitle>Pedir outra chave PIX ao cliente?</AlertDialogTitle>
            <AlertDialogDescription>A chave atual é apagada e o cliente volta a ver o aviso de tentativa falha com o formulário. Use quando a chave cadastrada não pertence ao comprador ou o PIX voltou.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => reset.mutate()}>Apagar e pedir outra</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
      <Dialog open={open} onOpenChange={(o) => !pay.isPending && setOpen(o)}>
        <DialogContent className="theme-pro platform-shell border-border">
          <DialogHeader>
            <DialogTitle className="font-pro">Confirmar reembolso pago do envio {refund.tracking_code}?</DialogTitle>
            <DialogDescription>{formatBRL(refund.amount_cents)} para {refund.customer_name}. O cliente passa a ver "Reembolso efetuado com sucesso". Marque só depois de pagar; não dá para desfazer.</DialogDescription>
          </DialogHeader>
          <label className="block text-xs font-semibold text-muted-foreground">Comprovante ou observação (opcional)
            <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} placeholder="Ex.: ID do PIX"
              className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pay.isPending}>Voltar</Button>
            <Button disabled={pay.isPending} onClick={() => pay.mutate()}>{pay.isPending && <Loader2 className="animate-spin" />}Confirmar pagamento</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
