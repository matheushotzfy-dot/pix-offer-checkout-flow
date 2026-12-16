import { useEffect, useId } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { SupportTicket } from "@/lib/support";

/** Chamados visíveis ao usuário (RLS: os próprios, ou todos para admin), com tempo real. */
export function useTickets(userId: string | null, scope: "mine" | "all") {
  const qc = useQueryClient();
  const instance = useId();
  const key = ["support-tickets", scope, userId];

  useEffect(() => {
    if (!userId) return;
    const ch = supabase.channel(`support-tickets-${scope}-${userId}-${instance}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" },
        () => { void qc.invalidateQueries({ queryKey: ["support-tickets"] }); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [userId, scope, qc, instance]);

  return useQuery({
    queryKey: key,
    enabled: !!userId,
    refetchInterval: 15_000,
    queryFn: async () => {
      let q = supabase.from("support_tickets")
        .select("id, store_id, user_id, title, status, last_message_at, created_at")
        .order("last_message_at", { ascending: false }).limit(500);
      if (scope === "mine" && userId) q = q.eq("user_id", userId);
      const { data, error } = await q;
      if (error) throw error;
      return data as SupportTicket[];
    },
  });
}
