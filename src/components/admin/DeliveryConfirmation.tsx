import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { brtDateTime } from "@/lib/admin/format";

export interface DeliveryConfirmationProps { orderId: string; status: string; deliveredAt?: string | null }
export function DeliveryConfirmation({ orderId, status, deliveredAt }: DeliveryConfirmationProps) {
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("delivery-status", { body: { order_id: orderId } });
      if (error) {
        const response = (error as { context?: Response }).context;
        const detail = await response?.json().catch(() => null);
        throw new Error(detail?.error ?? "Não foi possível confirmar a entrega.");
      }
      if (!data?.delivered_at) throw new Error("A entrega não foi registrada.");
    },
    onSuccess: async () => { toast.success("Entrega confirmada. Jornada encerrada."); await cache.invalidateQueries({ queryKey: ["admin-sales"] }); },
    onError: (error: Error) => toast.error(error.message),
  });
  if (deliveredAt) return <p className="flex items-center gap-2 text-sm text-primary"><CheckCircle2 className="h-4 w-4" />Entregue · {brtDateTime(deliveredAt)}</p>;
  if (status !== "paid") return null;
  return <AlertDialog>
    <AlertDialogTrigger asChild><Button variant="outline" disabled={mutation.isPending}><Truck className="mr-2 h-4 w-4" />Marcar como entregue</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Confirmar recebimento do pedido?</AlertDialogTitle><AlertDialogDescription>Confirme somente quando o destinatário tiver recebido. A sequência de tentativas e a emissão automática por ausência serão interrompidas.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => mutation.mutate()} disabled={mutation.isPending}>{mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar entrega</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
