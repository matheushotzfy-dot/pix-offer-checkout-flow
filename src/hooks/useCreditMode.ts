import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Modo créditos da plataforma (interruptor geral do administrador).
 * Ligado: cada rastreio consome 1 crédito. Desligado: rastreios entram sem crédito.
 * Enquanto carrega ou se a leitura falhar, vale "ligado" (o comportamento mais restritivo).
 */
export function useCreditMode(): { enabled: boolean; isLoading: boolean } {
  const query = useQuery<boolean>({
    queryKey: ["credit-mode"],
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("credit_mode_enabled");
      if (error) throw new Error(error.message);
      return data !== false;
    },
  });
  return { enabled: query.data ?? true, isLoading: query.isPending };
}
