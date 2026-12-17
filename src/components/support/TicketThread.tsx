import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { BODY_MAX, uploadSupportImage, useAttachmentUrl, validateReply, type SupportMessage, type SupportTicket } from "@/lib/support";
import { ImagePicker } from "./ImagePicker";

export interface TicketThreadProps {
  ticket: SupportTicket;
  viewer: "customer" | "admin";
  userId: string;
}

const Attachment = ({ path }: { path: string }) => {
  const url = useAttachmentUrl(path);
  const [open, setOpen] = useState(false);
  if (!url) return <div className="mt-2 h-24 w-32 animate-pulse rounded-md bg-muted" />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 block" aria-label="Ampliar foto">
        <img src={url} alt="Foto anexada" loading="lazy" className="max-h-40 rounded-md border border-border object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="theme-pro platform-shell max-w-3xl border-border p-2">
          <DialogTitle className="sr-only">Foto anexada</DialogTitle>
          <img src={url} alt="Foto anexada ampliada" className="max-h-[80vh] w-full rounded-md object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
};

const LABEL = { customer: "Cliente", agent_ai: "Agent AI", admin: "Suporte conX" } as const;

/** Conversa simples do chamado; atualiza em tempo real com consulta de reserva. */
export const TicketThread = ({ ticket, viewer, userId }: TicketThreadProps) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const instance = useId();
  const endRef = useRef<HTMLDivElement>(null);

  const { data: messages, isPending, isError } = useQuery({
    queryKey: ["support-messages", ticket.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages")
        .select("id, ticket_id, author, body, image_path, created_at")
        .eq("ticket_id", ticket.id).order("created_at", { ascending: true });
      if (error) throw error;
      return data as SupportMessage[];
    },
    refetchInterval: 15_000,
  });

  useEffect(() => {
    const ch = supabase.channel(`support-msg-${ticket.id}-${instance}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `ticket_id=eq.${ticket.id}` },
        () => { void qc.invalidateQueries({ queryKey: ["support-messages", ticket.id] }); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [ticket.id, qc, instance]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [messages?.length]);

  const closed = ticket.status === "closed";
  const canReply = viewer === "admin" || !closed;

  const send = async () => {
    const err = validateReply(text);
    if (err) { toast({ title: err, variant: "destructive" }); return; }
    setBusy(true);
    try {
      const image_path = file ? await uploadSupportImage(userId, file) : null;
      const { error } = await supabase.from("support_messages").insert({
        ticket_id: ticket.id, author: viewer, author_user_id: userId, body: text.trim(), image_path,
      });
      if (error) throw error;
      setText(""); setFile(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["support-messages", ticket.id] }),
        qc.invalidateQueries({ queryKey: ["support-tickets"] }),
      ]);
    } catch {
      toast({ title: "Não foi possível enviar", description: closed ? "Este chamado foi encerrado." : "Tente novamente.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 divide-y divide-border overflow-y-auto">
        {isPending ? <p className="py-6 text-sm text-muted-foreground">Carregando…</p>
          : isError ? <p className="py-6 text-sm text-destructive">Não foi possível carregar a conversa.</p>
          : messages?.map((m) => (
            <div key={m.id} className={cn("py-4", m.author !== "customer" && "-mx-3 rounded-md bg-cobalt-soft/50 px-3")}>
              <p className="mb-1.5 text-[11px] text-muted-foreground">
                <span className={cn("font-bold", m.author === "customer" ? "text-foreground" : "text-primary")}>{LABEL[m.author]}</span>
                {" · "}{new Date(m.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </p>
              <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
              {m.image_path && <Attachment path={m.image_path} />}
            </div>
          ))}
        <div ref={endRef} />
      </div>

      {closed && (
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Lock className="h-3.5 w-3.5" /> Chamado encerrado{viewer === "admin" ? " · reabra para o cliente responder" : ""}
        </p>
      )}
      {canReply && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={BODY_MAX} rows={3}
            placeholder={viewer === "admin" ? "Escreva a resposta ao cliente…" : "Escreva sua mensagem…"} className="resize-none text-base sm:text-sm"
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send(); }} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ImagePicker file={file} onChange={setFile} onError={(msg) => toast({ title: msg, variant: "destructive" })} />
            <Button onClick={send} disabled={busy || !text.trim()} className="ml-auto gap-2">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {viewer === "admin" ? "Responder" : "Enviar"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
