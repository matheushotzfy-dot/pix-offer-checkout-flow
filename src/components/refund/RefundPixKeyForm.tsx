import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PIX_KEY_LABELS, PIX_KEY_TYPES, normalizePixKey, refundCall, validCpf, type PixKeyType, type RefundRequest } from "@/lib/refund";

export interface RefundPixKeyFormProps { orderId: string; proof: string; onSaved: (request: RefundRequest) => void }
const HINTS: Record<PixKeyType, string> = { cpf: "000.000.000-00", cnpj: "00.000.000/0000-00", email: "voce@email.com", phone: "(11) 99999-8888", random: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" };

/** Nova chave PIX do cliente, presa ao pedido da consulta e confirmada com o CPF da compra. */
export function RefundPixKeyForm({ orderId, proof, onSaved }: RefundPixKeyFormProps) {
  const [type, setType] = useState<PixKeyType>("cpf");
  const [key, setKey] = useState("");
  const [cpf, setCpf] = useState("");
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: () => refundCall<{ request: RefundRequest }>({ action: "pix_key", order_id: orderId, proof, cpf: cpf.trim(), type, key: key.trim() }),
    onSuccess: (saved) => onSaved(saved.request),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    if (!normalizePixKey(type, key)) { setValidation(`Confira a chave: ela não é um ${PIX_KEY_LABELS[type].toLowerCase()} válido.`); return; }
    if (!validCpf(cpf)) { setValidation("Informe o CPF completo usado na compra."); return; }
    setValidation("");
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-lg border border-border bg-muted/50 p-4 text-left">
      <h3 className="font-display text-base font-bold">Cadastre uma nova chave PIX</h3>
      <div className="space-y-2">
        <Label htmlFor="pix-type">Tipo da chave</Label>
        <select id="pix-type" value={type} onChange={(e) => { setType(e.target.value as PixKeyType); setKey(""); setValidation(""); }}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {PIX_KEY_TYPES.map((t) => <option key={t} value={t}>{PIX_KEY_LABELS[t]}</option>)}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="pix-key">Chave PIX</Label>
        <Input id="pix-key" autoComplete="off" maxLength={140} value={key} onChange={(e) => setKey(e.target.value)} placeholder={HINTS[type]} className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="pix-cpf">CPF usado na compra</Label>
        <Input id="pix-cpf" autoComplete="off" inputMode="numeric" maxLength={14} value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" className="h-11" />
        <p className="text-xs text-muted-foreground">Usamos o CPF só para confirmar que a chave é de quem fez esta compra.</p>
      </div>
      {(validation || save.error) && <p role="alert" className="text-sm text-destructive">{validation || save.error?.message}</p>}
      <Button type="submit" disabled={save.isPending} className="h-11 w-full">{save.isPending && <Loader2 className="animate-spin" />}Cadastrar chave e emitir reembolso</Button>
    </form>
  );
}
