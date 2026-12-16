import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Power } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { AdminStore } from "@/lib/adminData";

/** Troca a chave de API ou desativa/reativa o usuário, sempre com confirmação. */
export const UserKeyActions = ({ store }: { store: AdminStore }) => {
  const qc = useQueryClient();
  const done = async (message: string) => { toast.success(message); await qc.invalidateQueries({ queryKey: ["admin-data"] }); };
  const rotate = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_rotate_client_api_key", { p_store_id: store.id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => done("Nova chave gerada. A anterior parou de funcionar."),
    onError: (e: Error) => toast.error(e.message),
  });
  const active = !store.deleted_at;
  const toggle = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_set_client_active", { p_store_id: store.id, p_active: !active });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => done(active ? "Usuário desativado: a chave não aceita mais pedidos." : "Usuário reativado."),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={rotate.isPending}>{rotate.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}Gerar nova chave</Button></AlertDialogTrigger>
        <AlertDialogContent className="theme-pro platform-shell border-border">
          <AlertDialogHeader><AlertDialogTitle>Gerar nova chave para {store.name}?</AlertDialogTitle>
            <AlertDialogDescription>A chave atual para de funcionar na hora. O seller precisa receber a nova para continuar enviando pedidos.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => rotate.mutate()}>Gerar nova chave</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={toggle.isPending}>{toggle.isPending ? <Loader2 className="animate-spin" /> : <Power />}{active ? "Desativar usuário" : "Reativar usuário"}</Button></AlertDialogTrigger>
        <AlertDialogContent className="theme-pro platform-shell border-border">
          <AlertDialogHeader><AlertDialogTitle>{active ? `Desativar ${store.name}?` : `Reativar ${store.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>{active ? "A chave deixa de aceitar pedidos novos. Os envios já registrados continuam no rastreio e no painel." : "A chave volta a aceitar pedidos."}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => toggle.mutate()}>{active ? "Desativar" : "Reativar"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
