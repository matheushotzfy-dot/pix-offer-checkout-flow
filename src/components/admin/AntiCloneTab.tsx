import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RefreshCw, ShieldAlert, ShieldCheck, Target, TrendingDown } from "lucide-react";

interface Bucket {
  visits: number;
  sessions: number;
  convertedSessions: number;
  revenueCents: number;
}

interface SeriesPoint {
  day: string;
  redirected: number;
  stayed: number;
  decoyHit: number;
}

interface DecoyStatsResponse {
  from: string;
  to: string;
  redirected: Bucket;
  stayed: Bucket;
  decoyHit: Bucket;
  byDevice: Array<{ event: string; device: string; visits: number; sessions: number }>;
  totals: {
    sessions: number;
    redirectShare: number;
    lostSessions: number;
    valuePerStayedSessionCents: number;
    estimatedLostCents: number;
  };
  series: SeriesPoint[];
}

type PresetId = "7d" | "30d" | "90d";

const PRESETS: Array<{ id: PresetId; label: string; days: number }> = [
  { id: "7d", label: "7 dias", days: 7 },
  { id: "30d", label: "30 dias", days: 30 },
  { id: "90d", label: "90 dias", days: 90 },
];

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

interface KpiProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}

const Kpi = ({ icon, label, value, hint }: KpiProps) => (
  <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
    <div className="flex items-center gap-2 text-stone">
      {icon}
      <p className="text-[10px] font-bold uppercase tracking-[0.2em]">{label}</p>
    </div>
    <p className="mt-2 text-2xl font-extrabold text-foreground tabular-nums">{value}</p>
    {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
  </div>
);

export const AntiCloneTab = () => {
  const [preset, setPreset] = useState<PresetId>("30d");
  const [data, setData] = useState<DecoyStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const days = PRESETS.find((p) => p.id === preset)?.days ?? 30;
      const to = new Date();
      const from = new Date(to.getTime() - days * 24 * 3600_000);
      const { data: res, error: fnError } = await supabase.functions.invoke<DecoyStatsResponse>(
        "admin-decoy-stats",
        { body: { from: from.toISOString(), to: to.toISOString() } },
      );
      if (fnError) throw fnError;
      setData(res ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar métricas anti-clone.");
    } finally {
      setLoading(false);
    }
  }, [preset]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxSeries = useMemo(() => {
    if (!data?.series?.length) return 1;
    return Math.max(
      1,
      ...data.series.map((p) => Math.max(p.redirected, p.stayed, p.decoyHit)),
    );
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p.id)}
            className={cn(
              "px-4 py-2 rounded-xl text-sm font-bold border transition-colors",
              preset === p.id
                ? "bg-cobalt text-primary-foreground border-transparent"
                : "bg-card text-foreground border-ink/10 hover:bg-muted",
            )}
          >
            {p.label}
          </button>
        ))}
        <Button variant="outline" size="sm" className="ml-auto gap-2" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /> Atualizar
        </Button>
      </div>

      {error ? (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-2xl p-4 text-sm">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Desviados p/ isca"
          value={String(data?.redirected.sessions ?? 0)}
          hint={data ? `${pct(data.totals.redirectShare)} de todas as sessões` : undefined}
        />
        <Kpi
          icon={<Target className="h-4 w-4" />}
          label="Saíram sem converter"
          value={String(data?.totals.lostSessions ?? 0)}
          hint="Desviados que nunca geraram pedido pago"
        />
        <Kpi
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Permaneceram no site"
          value={String(data?.stayed.sessions ?? 0)}
          hint={data ? `Ticket/sessão ${brl(data.totals.valuePerStayedSessionCents)}` : undefined}
        />
        <Kpi
          icon={<TrendingDown className="h-4 w-4" />}
          label="Receita estimada perdida"
          value={brl(data?.totals.estimatedLostCents ?? 0)}
          hint={`Carregaram o isca: ${data?.decoyHit.sessions ?? 0}`}
        />
      </div>

      <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
          Evolução diária
        </p>
        {!data?.series?.length ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Sem dados no período. Os eventos aparecem aqui assim que houver tráfego no domínio de produção.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-destructive inline-block" /> Desviados</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-cobalt inline-block" /> Permaneceram</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-stone inline-block" /> Isca carregado</span>
            </div>
            <div className="overflow-x-auto">
              <div className="flex items-end gap-3 min-w-max h-40 pt-2">
                {data.series.map((p) => (
                  <div key={p.day} className="flex flex-col items-center gap-1">
                    <div className="flex items-end gap-0.5 h-32">
                      <div
                        className="w-2 rounded-t bg-destructive"
                        style={{ height: `${(p.redirected / maxSeries) * 100}%` }}
                        title={`Desviados: ${p.redirected}`}
                      />
                      <div
                        className="w-2 rounded-t bg-cobalt"
                        style={{ height: `${(p.stayed / maxSeries) * 100}%` }}
                        title={`Permaneceram: ${p.stayed}`}
                      />
                      <div
                        className="w-2 rounded-t bg-stone"
                        style={{ height: `${(p.decoyHit / maxSeries) * 100}%` }}
                        title={`Isca: ${p.decoyHit}`}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {p.day.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AntiCloneTab;
