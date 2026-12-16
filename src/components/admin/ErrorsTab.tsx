import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw, Bug, ServerCrash, MousePointerClick, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { brtDateTime } from "@/lib/admin/format";
import { cn } from "@/lib/utils";
import TrackingHealthCard from "./TrackingHealthCard";

type Period = "today" | "24h" | "7d";

interface ErrorRow {
  id: string;
  source: string;
  scope: string;
  severity: string;
  message: string;
  details: unknown;
  order_id: string | null;
  route: string | null;
  gateway: string | null;
  user_agent: string | null;
  created_at: string;
}

const brtDayStartUtcIso = (offsetDays: number) => {
  const now = new Date();
  const brt = new Date(now.getTime() - 3 * 3600_000);
  const startUtcMs = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() + offsetDays) + 3 * 3600_000;
  return new Date(startUtcMs).toISOString();
};

const fromIso = (p: Period) => {
  if (p === "today") return brtDayStartUtcIso(0);
  if (p === "24h") return new Date(Date.now() - 86_400_000).toISOString();
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
};

const SCOPE_LABEL: Record<string, string> = {
  js_runtime: "Erro de JavaScript",
  unhandled_promise: "Promise sem tratamento",
  resource_load: "Imagem/arquivo não carregou",
  create_order: "Falha ao criar pedido",
  pix_generate: "PIX não gerado",
  pix_generate_failed: "PIX não gerado (servidor)",
  gateway_attempt_failed: "Tentativa de gateway falhou",
  order_insert_failed: "Pedido não salvo",
  pix_copy: "Cliente não copiou o PIX",
  order_lookup: "Pedido não encontrado",
  cep_lookup: "Falha ao buscar CEP",
  tracking: "Falha no rastreio",
  checkout_other: "Outro erro no checkout",
};

const label = (scope: string) => SCOPE_LABEL[scope] ?? scope;

// Escopos que impedem a venda de acontecer — são os que realmente doem no bolso.
const CRITICAL = new Set(["create_order", "pix_generate", "pix_generate_failed", "order_insert_failed", "order_lookup"]);

const KpiCard = ({ label: l, value, hint, icon: Icon, tone }: {
  label: string; value: string; hint?: string; icon: React.ElementType; tone?: "danger" | "warn" | "neutral";
}) => (
  <div className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone truncate">{l}</p>
        <p className={cn("font-display text-2xl tracking-tight mt-1 truncate",
          tone === "danger" ? "text-destructive" : "text-ink")}>{value}</p>
      </div>
      <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0",
        tone === "danger" ? "bg-destructive/10" : "bg-cobalt-soft")}>
        <Icon className={cn("h-4 w-4", tone === "danger" ? "text-destructive" : "text-cobalt-shadow")} />
      </div>
    </div>
    {hint && <p className="text-[11px] text-stone mt-2">{hint}</p>}
  </div>
);

const ErrorsTab = () => {
  const [period, setPeriod] = useState<Period>("today");
  const [scope, setScope] = useState<string>("all");

  const from = useMemo(() => fromIso(period), [period]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["error-logs", period],
    queryFn: async (): Promise<ErrorRow[]> => {
      // Sem teto de registros: lemos em páginas de 1000 (limite do PostgREST)
      // até esgotar o período — nenhum erro fica de fora do painel.
      const PAGE = 1000;
      const all: ErrorRow[] = [];
      for (let page = 0; page < 500; page++) {
        const { data: chunk, error } = await supabase
          .from("error_logs")
          .select("*")
          .gte("created_at", from)
          .order("created_at", { ascending: false })
          .range(page * PAGE, page * PAGE + PAGE - 1);
        if (error) throw error;
        const rows = (chunk ?? []) as ErrorRow[];
        all.push(...rows);
        if (rows.length < PAGE) break;
      }
      return all;
    },
    refetchInterval: 60_000,
  });

  const rows = data ?? [];
  const filtered = scope === "all" ? rows : rows.filter((r) => r.scope === scope);

  const byScope = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.scope, (map.get(r.scope) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const critical = rows.filter((r) => CRITICAL.has(r.scope)).length;
  const clientSide = rows.filter((r) => r.source === "client").length;
  const serverSide = rows.length - clientSide;

  return (
    <div className="space-y-6">
      <TrackingHealthCard />

      <div className="bg-card border border-ink/10 rounded-3xl p-4 shadow-paper">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Período</p>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Hoje (BRT)</SelectItem>
                <SelectItem value="24h">Últimas 24h</SelectItem>
                <SelectItem value="7d">7 dias</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Tipo de erro</p>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {byScope.map(([s, n]) => (
                  <SelectItem key={s} value={s}>{label(s)} ({n})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <button
            onClick={() => refetch()}
            className="h-10 mt-auto rounded-xl bg-ink text-background font-sans font-bold text-sm flex items-center justify-center gap-2 hover:bg-ink/90 transition"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            Atualizar
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Erros no período" value={String(rows.length)} icon={Bug} hint="todos os registros do período" />
            <KpiCard
              label="Perda de venda"
              value={String(critical)}
              icon={AlertTriangle}
              tone={critical > 0 ? "danger" : "neutral"}
              hint="Pedido/PIX que não completou"
            />
            <KpiCard label="No navegador" value={String(clientSide)} icon={MousePointerClick} hint="JS, imagens, checkout" />
            <KpiCard label="No servidor" value={String(serverSide)} icon={ServerCrash} hint="Gateways e funções" />
          </div>

          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Agrupado</p>
              <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Onde estamos perdendo</h3>
            </div>
            {byScope.length === 0 ? (
              <p className="text-sm text-stone">Nenhum erro registrado no período. 🎉</p>
            ) : (
              <div className="space-y-2">
                {byScope.map(([s, n]) => {
                  const share = n / rows.length;
                  return (
                    <button
                      key={s}
                      onClick={() => setScope(s)}
                      className="w-full text-left rounded-2xl border border-ink/10 p-3 hover:bg-surface-soft transition"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className={cn("text-sm font-bold", CRITICAL.has(s) ? "text-destructive" : "text-ink")}>{label(s)}</p>
                        <p className="text-sm font-bold text-ink shrink-0">{n}</p>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-ink/10 overflow-hidden">
                        <div
                          className={cn("h-full rounded-full", CRITICAL.has(s) ? "bg-destructive" : "bg-cobalt")}
                          style={{ width: `${Math.max(4, share * 100)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">Detalhe</p>
                <h3 className="font-display text-xl tracking-tight text-ink mt-0.5">Últimos erros</h3>
              </div>
              {isFetching && <Loader2 className="h-4 w-4 animate-spin text-stone" />}
            </div>
            {filtered.length === 0 ? (
              <p className="text-sm text-stone">Nada aqui.</p>
            ) : (
              <div className="space-y-2">
                {filtered.slice(0, 80).map((r) => (
                  <details key={r.id} className="rounded-2xl border border-ink/10 p-3">
                    <summary className="cursor-pointer list-none">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className={cn("text-xs font-bold uppercase tracking-wider",
                            r.severity === "error" ? "text-destructive" : "text-stone")}>
                            {label(r.scope)} · {r.source}
                          </p>
                          <p className="text-sm text-ink mt-0.5 break-words">{r.message}</p>
                        </div>
                        <p className="text-[11px] text-stone shrink-0">{brtDateTime(r.created_at)}</p>
                      </div>
                    </summary>
                    <div className="mt-2 space-y-1 text-[11px] text-stone break-words">
                      {r.route && <p><strong>Página:</strong> {r.route}</p>}
                      {r.gateway && <p><strong>Gateway:</strong> {r.gateway}</p>}
                      {r.order_id && <p><strong>Pedido:</strong> {r.order_id}</p>}
                      {r.user_agent && <p><strong>Dispositivo:</strong> {r.user_agent}</p>}
                      {r.details ? (
                        <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-surface-soft p-2 text-[10px] text-ink/80">
                          {JSON.stringify(r.details, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ErrorsTab;
