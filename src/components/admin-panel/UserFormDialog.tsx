import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AdminStore } from "@/lib/adminData";
import { UserCredentials } from "./UserCredentials";

export interface UserFormDialogProps { open: boolean; store?: AdminStore | null; onClose: () => void }
interface Form { name: string; contact: string; email: string; phone: string }

const FIELDS: { key: keyof Form; label: string; type: string; placeholder: string; required: boolean; max: number }[] = [
  { key: "name", label: "Nome do usuário (loja)", type: "text", placeholder: "Loja Exemplo", required: true, max: 80 },
  { key: "contact", label: "Nome pessoal", type: "text", placeholder: "Maria Silva", required: true, max: 80 },
  { key: "email", label: "E-mail", type: "email", placeholder: "contato@loja.com.br", required: true, max: 254 },
  { key: "phone", label: "Telefone (opcional)", type: "tel", placeholder: "(11) 99999-8888", required: false, max: 20 },
];
const input = "mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const Fields = ({ store, onClose, onCreated }: { store?: AdminStore | null; onClose: () => void; onCreated: (c: { name: string; apiKey: string }) => void }) => {
  const [form, setForm] = useState<Form>({ name: store?.name ?? "", contact: store?.contact_name ?? "", email: store?.contact_email ?? "", phone: store?.phone ?? "" });
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const args = { p_name: form.name, p_contact_name: form.contact, p_email: form.email, p_phone: form.phone || undefined };
      if (store) {
        const { error } = await supabase.rpc("admin_update_client", { p_store_id: store.id, ...args });
        if (error) throw new Error(error.message);
        return null;
      }
      const { data, error } = await supabase.rpc("admin_create_client", args);
      if (error) throw new Error(error.message);
      const key = (data as { api_key?: string } | null)?.api_key;
      if (!key) throw new Error("O usuário foi criado, mas a chave não voltou. Abra o usuário na lista para copiá-la.");
      return key;
    },
    onSuccess: async (key) => {
      await qc.invalidateQueries({ queryKey: ["admin-data"] });
      if (key) onCreated({ name: form.name.trim(), apiKey: key });
      else { toast.success("Dados do usuário atualizados."); onClose(); }
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!save.isPending) save.mutate(); }}>
      {FIELDS.map((f) => (
        <label key={f.key} className="block text-xs font-semibold text-muted-foreground">{f.label}
          <input type={f.type} required={f.required} maxLength={f.max} value={form[f.key]} placeholder={f.placeholder}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))} className={input} />
        </label>
      ))}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}{store ? "Salvar dados" : "Emitir usuário e gerar chave"}</Button>
      </div>
    </form>
  );
};

/** Cria ou edita um usuário; ao criar, mostra a chave gerada pelo sistema. */
export const UserFormDialog = ({ open, store, onClose }: UserFormDialogProps) => {
  const [created, setCreated] = useState<{ name: string; apiKey: string } | null>(null);
  const close = () => { setCreated(null); onClose(); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="theme-pro max-h-[90dvh] overflow-y-auto border-border">
        <DialogHeader>
          <DialogTitle className="font-pro">{created ? `Usuário ${created.name} emitido` : store ? "Editar usuário" : "Emitir novo usuário"}</DialogTitle>
          <DialogDescription>{created ? "Envie ao seller apenas a chave e a documentação." : "O usuário não tem senha nem painel: ele só usa a chave de API."}</DialogDescription>
        </DialogHeader>
        {created ? (
          <div className="space-y-5"><UserCredentials name={created.name} apiKey={created.apiKey} /><div className="flex justify-end"><Button onClick={close}>Concluir</Button></div></div>
        ) : open && <Fields key={store?.id ?? "new"} store={store} onClose={close} onCreated={setCreated} />}
      </DialogContent>
    </Dialog>
  );
};
