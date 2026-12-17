import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail, Phone, Store, UserPlus, UserRound, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AdminStore } from "@/lib/adminData";
import { UserCredentials } from "./UserCredentials";

export interface UserFormDialogProps { open: boolean; store?: AdminStore | null; onClose: () => void }
interface Form { name: string; contact: string; email: string; phone: string }

const FIELDS: { key: keyof Form; label: string; type: string; placeholder: string; required: boolean; max: number; Icon: LucideIcon; hint: string; autoComplete: string }[] = [
  { key: "name", label: "Nome do usuário (loja)", type: "text", placeholder: "Loja Exemplo", required: true, max: 80, Icon: Store, hint: "Como a conta aparece no painel.", autoComplete: "organization" },
  { key: "contact", label: "Nome pessoal", type: "text", placeholder: "Maria Silva", required: true, max: 80, Icon: UserRound, hint: "Quem responde pela conta.", autoComplete: "name" },
  { key: "email", label: "E-mail", type: "email", placeholder: "contato@loja.com.br", required: true, max: 254, Icon: Mail, hint: "Um e-mail só pode ter um usuário.", autoComplete: "email" },
  { key: "phone", label: "Telefone (opcional)", type: "tel", placeholder: "(11) 99999-8888", required: false, max: 20, Icon: Phone, hint: "Com DDD.", autoComplete: "tel" },
];
const input = "h-12 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-base sm:text-sm text-foreground outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";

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
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!save.isPending) save.mutate(); }}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map(({ key, label, Icon, hint, ...f }) => (
          <div key={key}>
            <label htmlFor={`user-${key}`} className="block text-xs font-bold text-foreground">{label}</label>
            <span className="relative mt-1.5 block">
              <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input id={`user-${key}`} aria-describedby={`user-${key}-hint`} type={f.type} required={f.required} maxLength={f.max} value={form[key]} placeholder={f.placeholder} autoComplete={f.autoComplete}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))} className={input} />
            </span>
            <p id={`user-${key}-hint`} className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      {!store && <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">Ao emitir, o sistema gera a chave de API na hora. O usuário não tem senha nem painel.</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : !store && <UserPlus />}{store ? "Salvar dados" : "Emitir usuário e gerar chave"}</Button>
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
      <DialogContent className="theme-pro platform-shell max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-xl overflow-y-auto rounded-2xl border-border p-5 sm:p-7">
        <DialogHeader className="text-left">
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">{created ? <CheckCircle2 className="h-5 w-5" aria-hidden /> : <UserPlus className="h-5 w-5" aria-hidden />}</span>
          <DialogTitle className="font-pro text-xl">{created ? `Usuário ${created.name} emitido` : store ? "Editar usuário" : "Emitir novo usuário"}</DialogTitle>
          <DialogDescription>{created ? "Envie ao seller apenas a chave e a documentação." : store ? "Os dados de contato não mudam a chave de API." : "Preencha os dados do seller para criar a conta dele."}</DialogDescription>
        </DialogHeader>
        {created ? (
          <div className="space-y-5"><UserCredentials name={created.name} apiKey={created.apiKey} /><div className="flex justify-end"><Button onClick={close} className="w-full sm:w-auto">Concluir</Button></div></div>
        ) : open && <Fields key={store?.id ?? "new"} store={store} onClose={close} onCreated={setCreated} />}
      </DialogContent>
    </Dialog>
  );
};
