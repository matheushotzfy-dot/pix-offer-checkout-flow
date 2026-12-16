import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { refundCall, type RefundPurchase } from "@/lib/refund";
import { purchaseLinkToken } from "@/lib/refund-access";

export interface RefundAccessProps {
  purchase: RefundPurchase;
  onVerified: (token: string) => void;
}

export function RefundAccess({ purchase, onVerified }: RefundAccessProps) {
  const [link, setLink] = useState("");
  const email = useMutation({ mutationFn: () => refundCall<{ ok: boolean }>({ action: "verify_email", order_id: purchase.id, proof: purchase.proof }) });
  const verify = useMutation({
    mutationFn: async () => {
      const token = purchaseLinkToken(link, purchase.id);
      if (!token) throw new Error("Cole o link completo da página de pagamento, confirmação ou reembolso desta compra.");
      const result = await refundCall<{ purchases: RefundPurchase[] }>({ action: "lookup", query: purchase.id, access_token: token });
      if (!result.purchases.some(order => order.id === purchase.id && order.verified)) throw new Error("Este link não confirma sua compra. Confira o link original.");
      return token;
    },
    onSuccess: onVerified,
  });
  return <section className="space-y-3 border-t border-border pt-4">
    <p className="flex items-center gap-2 text-sm font-semibold"><LockKeyhole className="h-4 w-4 text-primary" />Confirme que a compra é sua</p>
    <p className="text-xs leading-relaxed text-muted-foreground">No aparelho usado na compra, o acesso é reconhecido automaticamente. Em outro aparelho, cole o link da página de pagamento ou o link recebido no e-mail original. Não é necessário receber um novo e-mail.</p>
    <Label htmlFor="purchase-link">Link da sua compra</Label>
    <Input id="purchase-link" type="url" autoComplete="off" value={link} onChange={event => setLink(event.target.value)} placeholder="https://…/obrigado/…?t=…" />
    <Button type="button" className="h-12 w-full" disabled={!link.trim() || verify.isPending} onClick={() => verify.mutate()}>{verify.isPending && <Loader2 className="animate-spin" />}Confirmar acesso à compra</Button>
    {verify.error && <p role="alert" className="text-sm text-destructive">{verify.error.message}</p>}
    <Button type="button" variant="outline" className="h-12 w-full" disabled={email.isPending || email.isSuccess} onClick={() => email.mutate()}>{email.isPending && <Loader2 className="animate-spin" />}{email.isSuccess ? "Link enviado ao e-mail da compra" : "Receber link no e-mail da compra"}</Button>
    {email.isSuccess && <p role="status" className="text-xs text-muted-foreground">Abra o link para confirmar sua compra e concluir a solicitação. Nenhum cancelamento foi feito ainda.</p>}
    {email.error && <p role="alert" className="text-sm text-destructive">{email.error.message}</p>}
  </section>;
}