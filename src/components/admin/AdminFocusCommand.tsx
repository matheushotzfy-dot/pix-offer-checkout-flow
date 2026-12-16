import { useMemo } from "react";
import { Settings2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAdminMetrics } from "@/hooks/useAdminMetrics";
import type { AdminGoal, AdminProfile, FocusMessage } from "@/hooks/useAdminPersonalization";

interface AdminFocusCommandProps {
  profile: AdminProfile;
  messages: FocusMessage[];
  goals: AdminGoal[];
  onSettingsOpen: () => void;
}

const startOfPeriod = (period: AdminGoal["period"]) => {
  const now = new Date();
  const brt = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  if (period === "monthly") brt.setDate(1);
  if (period === "weekly") brt.setDate(brt.getDate() - ((brt.getDay() + 6) % 7));
  brt.setHours(0, 0, 0, 0);
  return brt.toISOString();
};

const metricValue = (goal: AdminGoal, data?: ReturnType<typeof useAdminMetrics>["data"]) => {
  if (!data) return 0;
  if (goal.metric === "orders") return data.kpis.orders.value;
  if (goal.metric === "ticket") return data.kpis.ticket.value / 100;
  if (goal.metric === "conversion") return data.kpis.conv.value * 100;
  return data.kpis.revenue.value / 100;
};

const formatGoalValue = (goal: AdminGoal, value: number) => goal.metric === "revenue" || goal.metric === "ticket"
  ? value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
  : goal.metric === "conversion" ? `${value.toFixed(1)}%` : Math.round(value).toLocaleString("pt-BR");

export function AdminFocusCommand({ goals, onSettingsOpen }: AdminFocusCommandProps) {
  const primaryGoal = goals.find((goal) => goal.is_primary) ?? goals[0];
  const from = useMemo(() => startOfPeriod(primaryGoal?.period ?? "daily"), [primaryGoal?.period]);
  const metrics = useAdminMetrics({ from, to: new Date().toISOString() }, Boolean(primaryGoal));
  const current = primaryGoal ? metricValue(primaryGoal, metrics.data) : 0;
  const progress = primaryGoal ? Math.min((current / primaryGoal.target_value) * 100, 100) : 0;

  return (
    <section className="admin-command" aria-label="Meta da operação">
      {primaryGoal ? (
        <div className="admin-command__goal">
          <div>
            <span><Target className="h-3.5 w-3.5" /> Meta {primaryGoal.period === "daily" ? "do dia" : primaryGoal.period === "weekly" ? "da semana" : "do mês"} · {primaryGoal.title}</span>
            <strong>{progress.toFixed(0)}%</strong>
          </div>
          <div className="admin-command__numbers">
            <strong>{formatGoalValue(primaryGoal, current)}</strong>
            <span>de {formatGoalValue(primaryGoal, primaryGoal.target_value)}</span>
          </div>
          <Progress value={progress} className="h-1.5" />
          <p>{progress >= 100 ? "Meta atingida." : `Faltam ${formatGoalValue(primaryGoal, Math.max(primaryGoal.target_value - current, 0))}`}</p>
        </div>
      ) : (
        <div className="admin-empty-goal">
          <h3>Nenhuma meta definida</h3>
          <p>Defina uma meta para acompanhar a operação em tempo real.</p>
        </div>
      )}
      <Button variant="ghost" size="sm" className="admin-command__action" onClick={onSettingsOpen}>
        <Settings2 className="mr-2 h-4 w-4" />Configurar meta
      </Button>
    </section>
  );
}
