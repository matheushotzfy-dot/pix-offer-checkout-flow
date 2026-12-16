import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export interface ConfirmPurchaseButtonProps {
  purchaseId: string;
  storeName: string;
  credits: number;
  amountLabel: string;
}

/** Conclui manualmente uma venda pendente/falha; os créditos entram uma única vez. */
export const ConfirmPurchaseButton = ({ purchaseId, storeName, credits, amountLabel }: ConfirmPurchaseButtonProps) => {
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  const run = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>("admin-credits", {
        body: { action: "confirm_purchase", purchase_id: purchaseId },
      });
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? "erro");
      toast({ title: "Pagamento confirmado", description: `${credits} créditos liberados para ${storeName}.` });
      await qc.invalidateQueries({ queryKey: ["admin-data"] });
    } catch (e) {
      toast({ title: "Não foi possível confirmar", description: e instanceof Error ? e.message : "erro", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          Confirmar
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="theme-pro platform-shell border-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-pro">Confirmar pagamento manualmente?</AlertDialogTitle>
          <AlertDialogDescription>
            A venda de {amountLabel} será marcada como paga e {credits} créditos entrarão na conta {storeName}. Isso não pode ser desfeito por aqui.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={run}>Confirmar pagamento</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
