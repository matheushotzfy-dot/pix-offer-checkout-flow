import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { dayKey, formatDateTime, formatInt, rangeSeries, type ClientSummary } from "@/lib/adminData";
import { Empty, Panel } from "./KpiCard";
import { ProductThumb } from "./ProductThumb";

const tooltipStyle = { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 12, color: "hsl(var(--foreground))", fontSize: 12 };
const Fact = ({ label, children, alert }: { label: string; children: React.ReactNode; alert?: boolean }) => (
  <div><dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</dt><dd className={cn("mt-1", alert && "font-bold text-destructive")}>{children}</dd></div>
);

/** Envios dos últimos 14 dias, os produtos que o usuário mais enviou e a atividade da chave. */
export const UserInsights = ({ summary: s }: { summary: ClientSummary }) => {
  const now = Date.now();
  const series = rangeSeries(s.daily, dayKey(new Date(now - 13 * 86_400_000).toISOString()), dayKey(new Date(now).toISOString()));
  const requests = s.requests_ok + s.requests_error;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5 lg:items-start">
        <Panel title="Envios nos últimos 14 dias" className="lg:col-span-3">
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ left: -18, right: 4 }}>
                <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={8} />
                <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={tooltipStyle} formatter={(x: number) => [formatInt(x), "Envios"]} />
                <Bar dataKey="shipments" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Produtos mais enviados" className="lg:col-span-2">
          {s.products.length === 0 ? <Empty text="Nenhum produto enviado ainda." /> : (
            <ul className="-my-2 divide-y divide-border">
              {s.products.map((p) => (
                <li key={p.name} className="flex items-center gap-3 py-2">
                  <ProductThumb src={p.image_url} alt={p.name} className="h-10 w-10" />
                  <p className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug">{p.name}</p>
                  <p className="shrink-0 text-right text-xs text-muted-foreground"><span className="block font-mono text-sm font-bold text-foreground">{formatInt(p.units)} un.</span>{formatInt(p.orders)} envio(s)</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Atividade">
        <dl className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          <Fact label="Primeiro envio">{s.first_order_at ? formatDateTime(s.first_order_at) : "—"}</Fact>
          <Fact label="Último envio">{s.last_order_at ? formatDateTime(s.last_order_at) : "—"}</Fact>
          <Fact label="Requisições aceitas"><span className="font-mono">{formatInt(s.requests_ok)} de {formatInt(requests)}</span></Fact>
          <Fact label="Requisições recusadas" alert={s.requests_error > 0}><span className="font-mono">{formatInt(s.requests_error)}</span></Fact>
        </dl>
      </Panel>
    </div>
  );
};
