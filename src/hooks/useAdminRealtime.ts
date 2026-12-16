import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Chaves de query do painel que dependem de dados de pedidos/eventos. */
const ORDER_QUERY_KEYS = ["admin-sales", "admin-metrics", "admin-compare"] as const;

export interface AdminRealtimeState {
  /** Canal conectado e recebendo eventos. */
  connected: boolean;
  /** Timestamp (ms) da última mudança recebida do banco. */
  lastEventAt: number | null;
  /** Timestamp da venda que acabou de mudar para paga. */
  lastPaidSaleAt: number | null;
}

/**
 * Mantém o painel admin sincronizado em tempo real.
 *
 * Escuta mudanças em `orders` (novas vendas e mudança de status), `upsell_events`
 * e `error_logs`, invalidando as queries do React Query — sem precisar dar F5.
 * As atualizações são agrupadas (debounce) para evitar rajadas de refetch quando
 * vários webhooks chegam ao mesmo tempo.
 */
export function useAdminRealtime(enabled: boolean): AdminRealtimeState {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);
  const [lastPaidSaleAt, setLastPaidSaleAt] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const flush = (keys: readonly string[]) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        keys.forEach((key) => {
          queryClient.invalidateQueries({ queryKey: [key] });
        });
      }, 600);
    };

    const channel = supabase
      .channel("admin-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (payload) => {
        setLastEventAt(Date.now());
        const next = payload.new as { status?: string } | null;
        const previous = payload.old as { status?: string } | null;
        if (next?.status === "paid" && previous?.status !== "paid") setLastPaidSaleAt(Date.now());
        flush(ORDER_QUERY_KEYS);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "upsell_events" }, () => {
        setLastEventAt(Date.now());
        flush(ORDER_QUERY_KEYS);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "error_logs" }, () => {
        setLastEventAt(Date.now());
        flush(["error-logs"]);
      })
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
      });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      supabase.removeChannel(channel);
      setConnected(false);
    };
  }, [enabled, queryClient]);

  return { connected, lastEventAt, lastPaidSaleAt };
}
