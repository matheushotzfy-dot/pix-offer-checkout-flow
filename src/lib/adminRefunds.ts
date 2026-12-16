import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { RefundStage } from "@/lib/refund";

/** Reembolso como o painel administrativo enxerga, com a chave PIX completa. */
export interface AdminRefund {
  id: string; order_id: string; tracking_code: string; store_id: string | null; customer_name: string; customer_cpf: string;
  amount_cents: number; details: string; stage: RefundStage; created_at: string; deadline_at: string;
  first_attempt_due_at: string | null; auto_complete_at: string | null;
  pix_key: string | null; pix_key_type: string | null; pix_key_submitted_at: string | null;
  auto_complete_hold: boolean; completed_at: string | null; completed_auto: boolean; refund_reference: string | null; delivered_at: string | null;
}
export interface RefundCounts { awaiting_payment: number; due_today: number; attempt_failed: number; key_received: number; paid: number }
export const REFUND_STAGES: [RefundStage | "", string][] = [
  ["", "Todas as etapas"], ["awaiting_payment", "A pagar"], ["attempt_failed", "Aguardando chave"], ["key_received", "Chave recebida"], ["paid", "Pagos"],
];
export const REFUNDS_PAGE = 50;

/** Dia em que o prazo termina: a data guardada é a meia-noite seguinte, em Brasília. */
export const dueDay = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() - 1).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "—";
const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "—";

/** Etapa com a data que importa para a equipe em cada uma. */
export function refundStageLabel(r: Pick<AdminRefund, "stage" | "first_attempt_due_at" | "auto_complete_at" | "auto_complete_hold" | "completed_at" | "completed_auto">): string {
  if (r.stage === "paid") return r.completed_at && !r.completed_auto ? `Pago por vocês em ${day(r.completed_at)}` : `Pago automaticamente em ${day(r.completed_at ?? r.auto_complete_at)}`;
  if (r.stage === "attempt_failed") return "Tentativa falha, aguardando chave do cliente";
  if (r.stage === "key_received") return r.auto_complete_hold ? "Chave recebida, conclusão automática segurada" : `Chave recebida, pagar até ${dueDay(r.auto_complete_at)}`;
  return r.first_attempt_due_at ? `Pagar até ${dueDay(r.first_attempt_due_at)}` : "Sem valor a devolver";
}

export interface RefundsFilter { stage: RefundStage | null; storeId: string | null; term: string }

export const useAdminRefunds = ({ stage, storeId, term }: RefundsFilter) =>
  useInfiniteQuery({
    queryKey: ["admin-refunds", "list", stage, storeId, term],
    staleTime: 15_000,
    initialPageParam: null as { at: string; id: string } | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc("admin_refunds", {
        p_stage: stage ?? undefined, p_store_id: storeId ?? undefined, p_term: term.length >= 3 ? term : undefined,
        p_before: pageParam?.at, p_before_id: pageParam?.id, p_limit: REFUNDS_PAGE,
      });
      if (error) throw new Error("Não foi possível carregar os reembolsos.");
      return (data ?? []) as AdminRefund[];
    },
    getNextPageParam: (last) => {
      const tail = last[last.length - 1];
      return last.length < REFUNDS_PAGE || !tail ? undefined : { at: tail.created_at, id: tail.id };
    },
  });

/** Contadores por etapa. Antes de contar, grava as conclusões automáticas que já venceram. */
export const useRefundCounts = () =>
  useQuery<RefundCounts>({
    queryKey: ["admin-refunds", "counts"],
    staleTime: 15_000,
    queryFn: async () => {
      const settled = await supabase.rpc("settle_due_refunds");
      if (settled.error) console.error("settle_due_refunds failed", settled.error.message);
      const { data, error } = await supabase.rpc("admin_refund_counts");
      if (error) throw new Error("Não foi possível contar os reembolsos.");
      const row = data?.[0];
      return { awaiting_payment: Number(row?.awaiting_payment ?? 0), due_today: Number(row?.due_today ?? 0), attempt_failed: Number(row?.attempt_failed ?? 0), key_received: Number(row?.key_received ?? 0), paid: Number(row?.paid ?? 0) };
    },
  });
