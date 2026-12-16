import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, LifeBuoy, Loader2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { BODY_MAX, TITLE_MAX, friendlyError, uploadSupportImage, validateTicket, type SupportTicket } from "@/lib/support";
import { ImagePicker } from "@/components/support/ImagePicker";
import { TicketStatusPill } from "@/components/support/TicketStatusPill";
import { TicketThread } from "@/components/support/TicketThread";
import { useTickets } from "@/components/support/useTickets";
import type { Store } from "@/pages/Dashboard";

const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const NewTicketDialog = ({ open, onOpenChange, userId, onCreated }: {
  open: boolean; onOpenChange: (o: boolean) => void; userId: string; onCreated: (id: string) => void;
}) => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateTicket(title, body);
    if (err) { toast({ title: err, variant: "destructive" }); return; }
    setBusy(true);
    try {
      const image = file ? await uploadSupportImage(userId, file) : null;
      const { data, error } = await supabase.rpc("open_support_ticket", { p_title: title.trim(), p_body: body.trim(), p_image_path: image ?? undefined });
      if (error) throw new Error(friendlyError(error.message));
      setTitle(""); setBody(""); setFile(null);
      await qc.invalidateQueries({ queryKey: ["support-tickets"] });
      onOpenChange(false);
      onCreated(data as string);
    } catch (e) {
      toast({ title: "Não foi possível abrir o chamado", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="theme-pro platform-shell border-border sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-pro">Abrir chamado</DialogTitle>
          <DialogDescription>Conte o que aconteceu. Nossa equipe responde por aqui.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ticket-title">Título</Label>
            <Input id="ticket-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder="Ex.: Pedido não gerou rastreio" className="text-base sm:text-sm" />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between"><Label htmlFor="ticket-body">Motivo</Label><span className="text-[11px] tabular-nums text-muted-foreground">{body.length}/{BODY_MAX}</span></div>
            <Textarea id="ticket-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} rows={5} placeholder="Descreva o problema com o máximo de detalhes" className="resize-none text-base sm:text-sm" />
          </div>
          <ImagePicker file={file} onChange={setFile} onError={(m) => toast({ title: m, variant: "destructive" })} />
          <Button type="submit" disabled={busy} className="w-full gap-2">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Enviar chamado</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const CloseButton = ({ ticket }: { ticket: SupportTicket }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const close = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("close_own_support_ticket", { p_ticket_id: ticket.id });
    setBusy(false);
    if (error) { toast({ title: "Não foi possível encerrar", variant: "destructive" }); return; }
    toast({ title: "Chamado encerrado" });
    await qc.invalidateQueries({ queryKey: ["support-tickets"] });
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={busy} className="gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Encerrar chamado</Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="theme-pro platform-shell border-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-pro">Encerrar este chamado?</AlertDialogTitle>
          <AlertDialogDescription>Depois de encerrado, não é possível enviar novas mensagens. Se precisar, abra um novo chamado.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={close}>Encerrar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const SupportTab = ({ store }: { store: Store }) => {
  const userId = store.user_id;
  const tickets = useTickets(userId, "mine");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const selected = tickets.data?.find((t) => t.id === openId) ?? null;

  if (selected) {
    return (
      <div className="operation-section">
        <button onClick={() => setOpenId(null)} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar aos chamados
        </button>
        <div className="mb-2 flex flex-wrap items-center gap-3 border-b border-border pb-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-base font-bold text-ink">{selected.title}</h2>
            <p className="text-[11px] text-muted-foreground">Aberto em {fmt(selected.created_at)}</p>
          </div>
          <TicketStatusPill status={selected.status} />
          {selected.status !== "closed" && <CloseButton ticket={selected} />}
        </div>
        <TicketThread ticket={selected} viewer="customer" userId={userId} />
      </div>
    );
  }

  return (
    <div className="operation-section">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
          <LifeBuoy className="h-4 w-4 text-primary" /> Chamados ({tickets.data?.length ?? 0})
        </h2>
        <Button size="sm" onClick={() => setCreating(true)} className="gap-1.5"><Plus className="h-4 w-4" /> Abrir chamado</Button>
      </div>
      {tickets.isPending ? <p className="text-sm text-muted-foreground">Carregando…</p>
        : tickets.isError ? <p className="text-sm text-destructive">Não foi possível carregar seus chamados.</p>
        : !tickets.data?.length ? <p className="text-sm text-muted-foreground">Nenhum chamado aberto. Precisa de ajuda com integração, créditos ou rastreios? Abra um chamado.</p>
        : (
          <div className="overflow-x-auto">
            <table className="min-w-[520px]">
              <thead><tr><th>Título</th><th>Última atividade</th><th>Status</th></tr></thead>
              <tbody>
                {tickets.data.map((t) => (
                  <tr key={t.id} onClick={() => setOpenId(t.id)} className="cursor-pointer hover:bg-muted/40">
                    <td><button className="max-w-72 truncate text-left font-semibold hover:text-primary focus-visible:outline-none focus-visible:underline">{t.title}</button></td>
                    <td className="text-muted-foreground">{fmt(t.last_message_at)}</td>
                    <td><TicketStatusPill status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <NewTicketDialog open={creating} onOpenChange={setCreating} userId={userId} onCreated={setOpenId} />
    </div>
  );
};

export default SupportTab;
