import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type TicketStatus = "open" | "answered" | "closed";
export type MessageAuthor = "customer" | "agent_ai" | "admin";

export interface SupportTicket {
  id: string;
  store_id: string;
  user_id: string;
  title: string;
  status: TicketStatus;
  last_message_at: string;
  created_at: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  author: MessageAuthor;
  body: string;
  image_path: string | null;
  created_at: string;
}

export const BUCKET = "support-attachments";
export const TITLE_MAX = 120;
export const BODY_MAX = 2000;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const STATUS_LABEL: Record<TicketStatus, string> = { open: "Aberto", answered: "Respondido", closed: "Fechado" };

/** Validação do formulário de abertura; retorna mensagem de erro ou null. */
export function validateTicket(title: string, body: string): string | null {
  const t = title.trim();
  const b = body.trim();
  if (t.length < 3) return "Informe um título com pelo menos 3 caracteres.";
  if (t.length > TITLE_MAX) return `O título pode ter até ${TITLE_MAX} caracteres.`;
  if (!b) return "Descreva o motivo do chamado.";
  if (b.length > BODY_MAX) return `O motivo pode ter até ${BODY_MAX} caracteres.`;
  return null;
}

export function validateReply(body: string): string | null {
  const b = body.trim();
  if (!b) return "Escreva uma mensagem.";
  if (b.length > BODY_MAX) return `A mensagem pode ter até ${BODY_MAX} caracteres.`;
  return null;
}

export function validateImage(file: { type: string; size: number }): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "Envie uma imagem JPG, PNG ou WEBP.";
  if (file.size > IMAGE_MAX_BYTES) return "A imagem pode ter até 5 MB.";
  return null;
}

/** Envia a foto para a pasta do próprio usuário e devolve o caminho salvo. */
export async function uploadSupportImage(userId: string, file: File): Promise<string> {
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Não foi possível enviar a imagem.");
  return path;
}

/**
 * Baixa o anexo com a sessão de quem está vendo e devolve um endereço local (blob:).
 * Nenhum link compartilhável é emitido: cada leitura passa pelas regras de acesso
 * e o endereço deixa de valer quando a tela fecha.
 */
export function useAttachmentUrl(path: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) { setUrl(null); return; }
    let alive = true;
    let local: string | null = null;
    supabase.storage.from(BUCKET).download(path).then(({ data, error }) => {
      if (!alive || error || !data) return;
      local = URL.createObjectURL(data);
      setUrl(local);
    });
    return () => {
      alive = false;
      if (local) URL.revokeObjectURL(local);
      setUrl(null);
    };
  }, [path]);
  return url;
}

export const friendlyError = (msg: string): string =>
  msg.includes("rate limited") ? "Você abriu muitos chamados recentemente. Tente novamente mais tarde."
    : msg.includes("store not found") ? "Sua conta ainda não está pronta. Recarregue a página."
    : "Não foi possível concluir. Tente novamente.";
