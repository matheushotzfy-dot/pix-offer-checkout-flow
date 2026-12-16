import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Activity, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";

/** Períodos pré-definidos. O período é sempre calculado no fuso de Brasília (UTC-3, sem DST). */
export type PresetId = "today" | "yesterday" | "7d" | "30d" | "custom";

interface GatewayStat {
  gateway: string;
  pixGenerated: number;
  paid: number;
  pending: number;
  failed: number;
  revenueCents: number;
  conv: number;
  ticketCents: number;
  revenuePerPixCents: number;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
  prevConv: number;
  convDelta: number;
  prevRevenueCents: number;
  revenueDelta: number;
}

interface GatewayStatsResponse {
  from: string;
  to: string;
  activeGateway: string;
  gateways: GatewayStat[];
  totals: { pixGenerated: number; paid: number; revenueCents: number; conv: number; ticketCents: number };
}

const BRT_OFFSET_MS = 3 * 3600_000;

/** Início do dia (00:00 BRT) deslocado em `daysAgo` dias, retornado em UTC. */
const brtDayStart = (daysAgo = 0): Date => {
  const brtNow = new Date(Date.now() - BRT_OFFSET_MS);
  const d = new Date(
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate() - daysAgo),
  );
  return new Date(d.getTime() + BRT_OFFSET_MS);
};

const rangeForPreset = (preset: PresetId, customFrom: string, customTo: string): { from: Date; to: Date } | null => {
  switch (preset) {
    case "today":
      return { from: brtDayStart(0), to: new Date() };
    case "yesterday":
      return { from: brtDayStart(1), to: new Date(brtDayStart(0).getTime() - 1) };
    case "7d":
      return { from: brtDayStart(6), to: new Date() };
    case "30d":
      return { from: brtDayStart(29), to: new Date() };
    case "custom": {
      if (!customFrom || !customTo) return null;
      const from = new Date(`${customFrom}T00:00:00-03:00`);
      const to = new Date(`${customTo}T23:59:59-03:00`);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return null;
      return { from, to };
    }
    default:
      return null;
  }
};

const PRESETS: { id: PresetId; label: string }[] = [
  { id: "today", label: "Hoje" },
  { id: "yesterday", label: "Ontem" },
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
  { id: "custom", label: "Personalizado" },
];

const GATEWAY_LABELS: Record<string, string> = {
  fruitfy: "Fruitfy",
  venopag: "VenoPag",
  veopag: "VeoPag",
  bspay: "BSPay",
  hotzfy: "Hotzfy",
};

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const ptsLabel = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)} p.p.`;

const todayIsoBrt = () => new Date(Date.now() - BRT_OFFSET_MS).toISOString().slice(0, 10);

export default function GatewayStatsTab() {
  const [preset, setPreset] = useState<PresetId>("today");
  const [customFrom, setCustomFrom] = useState(todayIsoBrt());
  const [customTo, setCustomTo] = useState(todayIsoBrt());
  const [data, setData] = useState<GatewayStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => rangeForPreset(preset, customFrom, customTo), [preset, customFrom, customTo]);

  const load = useCallback(async () => {
    if (!range) {
      setError("Selecione um período válido (início antes do fim).");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Garante um access token válido (renovando se preciso) antes de invocar —
      // sem isso a chamada pode sair sem Authorization e voltar 401.
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Entre novamente no painel.");
      const { data: res, error: fnError } = await supabase.functions.invoke<GatewayStatsResponse>(
        "admin-gateway-stats",
        {
          body: { from: range.from.toISOString(), to: range.to.toISOString() },
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (fnError) throw fnError;
      if (!res || (res as unknown as { error?: string }).error) {
        throw new Error((res as unknown as { error?: string })?.error || "Resposta inválida");
      }
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar conversão por gateway.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => { void load(); }, [load]);

  // Atualização automática a cada 60s para acompanhar o gateway ligado em tempo quase real.
  useEffect(() => {
    const id = window.setInterval(() => { void load(); }, 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const best = useMemo(() => {
    const eligible = (data?.gateways ?? []).filter((g) => g.pixGenerated >= 20);
    if (eligible.length === 0) return null;
    return eligible.reduce((a, b) => (b.conv > a.conv ? b : a));
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Filtros de período */}
      <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
              Conversão por gateway
            </p>
            <h2 className="font-display text-2xl tracking-tight mt-1">
              PIX gerados × pagos, separados por gateway
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Cada pedido guarda qual gateway gerou o PIX. Ao ligar uma gateway, ela passa a
              contabilizar automaticamente a partir daquele momento.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="gap-2">
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /> Atualizar
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                "rounded-xl border px-4 py-2 text-sm font-semibold transition-colors",
                preset === p.id
                  ? "border-cobalt bg-cobalt-soft text-ink"
                  : "border-ink/10 bg-card text-muted-foreground hover:border-ink/30",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 max-w-md">
            <div className="space-y-1">
              <Label htmlFor="gw-from" className="text-xs">Início</Label>
              <Input id="gw-from" type="date" value={customFrom} max={customTo}
                onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="gw-to" className="text-xs">Fim</Label>
              <Input id="gw-to" type="date" value={customTo} min={customFrom} max={todayIsoBrt()}
                onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          </div>
        )}

        {data && (
          <p className="text-xs text-muted-foreground mt-4">
            Período: {new Date(data.from).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            {" → "}
            {new Date(data.to).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            {" · Gateway ativa: "}
            <strong className="text-ink">{GATEWAY_LABELS[data.activeGateway] ?? data.activeGateway}</strong>
          </p>
        )}
      </div>

      {error && (
        <div className="bg-card border border-destructive/30 rounded-3xl p-5 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Totais do período */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "PIX gerados", value: data.totals.pixGenerated.toLocaleString("pt-BR") },
            { label: "Pagos", value: data.totals.paid.toLocaleString("pt-BR") },
            { label: "Conversão geral", value: pct(data.totals.conv) },
            { label: "Receita", value: brl(data.totals.revenueCents) },
          ].map((c) => (
            <div key={c.label} className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">{c.label}</p>
              <p className="font-display text-2xl tracking-tight mt-1">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {best && (
        <div className="bg-cobalt-soft border border-cobalt/30 rounded-2xl p-4 flex items-center gap-3">
          <Activity className="h-5 w-5 text-cobalt shrink-0" />
          <p className="text-sm">
            Melhor conversão do período (mín. 20 PIX):{" "}
            <strong>{GATEWAY_LABELS[best.gateway] ?? best.gateway}</strong> com{" "}
            <strong>{pct(best.conv)}</strong> e {brl(best.revenuePerPixCents)} de receita por PIX gerado.
          </p>
        </div>
      )}

      {/* Tabela por gateway */}
      <div className="bg-card border border-ink/10 rounded-3xl overflow-hidden shadow-paper">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-[10px] uppercase tracking-[0.14em] text-stone">
              <tr>
                <th className="text-left font-bold px-4 py-3">Gateway</th>
                <th className="text-right font-bold px-4 py-3">PIX gerados</th>
                <th className="text-right font-bold px-4 py-3">Pagos</th>
                <th className="text-right font-bold px-4 py-3">Conversão</th>
                <th className="text-right font-bold px-4 py-3">vs. período anterior</th>
                <th className="text-right font-bold px-4 py-3">Receita</th>
                <th className="text-right font-bold px-4 py-3">Ticket médio</th>
                <th className="text-right font-bold px-4 py-3">R$ / PIX</th>
                <th className="text-right font-bold px-4 py-3">Pendentes</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">Carregando…</td></tr>
              )}
              {data && data.gateways.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                  Nenhum PIX gerado nesse período.
                </td></tr>
              )}
              {(data?.gateways ?? []).map((g) => {
                const isActive = g.gateway === data?.activeGateway;
                const up = g.convDelta >= 0;
                return (
                  <tr key={g.gateway} className="border-t border-ink/5">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">
                          {GATEWAY_LABELS[g.gateway] ?? g.gateway}
                        </span>
                        {isActive && (
                          <span className="rounded-full bg-cobalt/10 text-cobalt text-[10px] font-bold px-2 py-0.5">
                            ATIVA
                          </span>
                        )}
                      </div>
                      {g.lastOrderAt && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          último PIX:{" "}
                          {new Date(g.lastOrderAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{g.pixGenerated.toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{g.paid.toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{pct(g.conv)}</td>
                    <td className="px-4 py-3 text-right">
                      {g.prevConv > 0 ? (
                        <span className={cn("inline-flex items-center gap-1 tabular-nums",
                          up ? "text-emerald-600" : "text-destructive")}>
                          {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                          {ptsLabel(g.convDelta)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{brl(g.revenueCents)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{brl(g.ticketCents)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{brl(g.revenuePerPixCents)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {g.pending.toLocaleString("pt-BR")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        O Kit Ritual Completo (pós-PIX) não entra nesta conta — ele é um adicional de quem já comprou e
        distorceria a conversão. Pedidos anteriores a esta função aparecem como
        “não identificado”, pois o gateway não era gravado no pedido.
      </p>
    </div>
  );
}
