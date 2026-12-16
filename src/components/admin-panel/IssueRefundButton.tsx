import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ORDER_QUERY_KEYS } from "@/lib/adminData";
import { refundCall } from "@/lib/refund";

export interface IssueRefundButtonProps { orderId: string; trackingCode: string }

/** Emite o reembolso de um envio: cancela o pedido e cria a devolução a pagar na aba Reembolsos. */
export const IssueRefundButton = ({ orderId, trackingCode }: IssueRefundButtonProps) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const qc = useQueryClient();
  const issue = useMutation({
    mutationFn: () => refundCall<{ ok: boolean }>({ action: "admin_issue", order_id: orderId, reason: reason.trim(), confirmed: true }),
    onSuccess: async () => {
      toast.success(`Reembolso do envio ${trackingCode} emitido. Registre o pagamento na aba Reembolsos.`);
      setOpen(false); setReason("");
      await Promise.all(ORDER_QUERY_KEYS.map((key) => qc.invalidateQueries({ queryKey: [key] })));
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const valid = reason.trim().length >= 3;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`Emitir reembolso do envio ${trackingCode}`}><RotateCcw />Emitir reembolso</Button>
      <Dialog open={open} onOpenChange={(o) => !issue.isPending && setOpen(o)}>
        <DialogContent className="theme-pro platform-shell border-border">
          <DialogHeader>
            <DialogTitle className="font-pro">Emitir reembolso do envio {trackingCode}?</DialogTitle>
            <DialogDescription>O pedido é cancelado, o rastreio do cliente passa a mostrar o reembolso e a devolução entra na aba Reembolsos para vocês registrarem o pagamento. Não dá para desfazer.</DialogDescription>
          </DialogHeader>
          <label className="block text-xs font-semibold text-muted-foreground">Motivo
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="Ex.: cliente desistiu da compra"
              className="mt-1 w-full rounded-xl border border-input bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={issue.isPending}>Voltar</Button>
            <Button variant="destructive" disabled={!valid || issue.isPending} onClick={() => issue.mutate()}>{issue.isPending && <Loader2 className="animate-spin" />}Confirmar reembolso</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
