import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Saúde do rastreamento Meta nas últimas 24h.
 *
 * Três perguntas que o painel precisa responder sem abrir o Gerenciador:
 *  1. Quais eventos estão saindo e em que volume?
 *  2. Algum envio está falhando?
 *  3. Existe venda paga que NÃO virou evento de compra? (o pior cenário)
 */
interface EventLogRow {
  event_name: string;
  attempt_status: string;
  created_at: string;
}

interface Health {
  byEvent: Array<{ name: string; success: number; failed: number }>;
  totalFailed: number;
  paidWithoutPurchase: number;
  paidTotal: number;
}

const WINDOW_MS = 24 * 60 * 60 * 1000;

const fetchHealth = async (): Promise<Health> => {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  // Log de eventos: paginado, porque um dia de tráfego passa de 1000 linhas.
  const PAGE = 1000;
  const logs: EventLogRow[] = [];
  for (let page = 0; page < 200; page++) {
    const { data, error } = await supabase
      .from("capi_event_logs")
      .select("event_name, attempt_status, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    const rows = (data ?? []) as EventLogRow[];
    logs.push(...rows);
    if (rows.length < PAGE) break;
  }

  const map = new Map<string, { success: number; failed: number }>();
  for (const row of logs) {
    const entry = map.get(row.event_name) ?? { success: 0, failed: 0 };
    if (row.attempt_status === "success") entry.success += 1;
    else entry.failed += 1;
    map.set(row.event_name, entry);
  }

  const byEvent = [...map.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.success + b.failed - (a.success + a.failed));

  // Vendas pagas sem evento de compra registrado — o furo que custa dinheiro.
  const { count: paidTotal } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "paid")
    .eq("is_test", false)
    .gte("created_at", since);

  const { count: missing } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "paid")
    .eq("is_test", false)
    .is("purchase_event_sent_at", null)
    .gte("created_at", since);

  return {
    byEvent,
    totalFailed: byEvent.reduce((acc, e) => acc + e.failed, 0),
    paidWithoutPurchase: missing ?? 0,
    paidTotal: paidTotal ?? 0,
  };
};

const TrackingHealthCard = () => {
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["tracking-health"],
    queryFn: fetchHealth,
    refetchInterval: 120_000,
  });

  const healthy = useMemo(
    () => Boolean(data && data.totalFailed === 0 && data.paidWithoutPurchase === 0),
    [data],
  );

  return (
    <div className="bg-card border border-ink/10 rounded-3xl p-4 shadow-paper space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-cobalt-soft flex items-center justify-center shrink-0">
            <Activity className="h-4 w-4 text-cobalt-shadow" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">Saúde do rastreamento</p>
            <p className="text-sm text-ink truncate">Eventos enviados ao Meta nas últimas 24h</p>
          </div>
        </div>
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-stone shrink-0" />}
      </div>

      {isLoading || !data ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <div
            className={cn(
              "flex items-start gap-2 rounded-2xl p-3 text-sm",
              healthy ? "bg-cobalt-soft/60 text-ink" : "bg-destructive/10 text-destructive",
            )}
          >
            {healthy ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />}
            <p className="min-w-0">
              {healthy
                ? "Tudo certo: nenhum envio falhou e toda venda paga gerou evento de compra."
                : `${data.totalFailed} envio(s) com falha · ${data.paidWithoutPurchase} venda(s) paga(s) sem evento de compra.`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {data.byEvent.map((e) => (
              <div key={e.name} className="rounded-2xl border border-ink/10 p-3 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone truncate">{e.name}</p>
                <p className="font-display text-xl text-ink tracking-tight">{e.success.toLocaleString("pt-BR")}</p>
                {e.failed > 0 && <p className="text-[11px] text-destructive">{e.failed} falha(s)</p>}
              </div>
            ))}
            {data.byEvent.length === 0 && (
              <p className="text-sm text-stone col-span-full">Nenhum evento registrado nas últimas 24h.</p>
            )}
          </div>

          <p className="text-[11px] text-stone">
            Vendas pagas no período: {data.paidTotal.toLocaleString("pt-BR")} (pedidos de teste não entram nesta conta).
          </p>
        </>
      )}
    </div>
  );
};

export default TrackingHealthCard;
