import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dayKey, formatInt, rangeSeries, type ClientSummary } from "@/lib/adminData";
import { Empty, Panel } from "./KpiCard";
import { ProductThumb } from "./ProductThumb";

const tooltipStyle = { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 12, color: "hsl(var(--foreground))", fontSize: 12 };

/** Envios dos últimos 14 dias e os produtos que o usuário mais enviou. */
export const UserInsights = ({ summary }: { summary: ClientSummary }) => {
  const now = Date.now();
  const series = rangeSeries(summary.daily, dayKey(new Date(now - 13 * 86_400_000).toISOString()), dayKey(new Date(now).toISOString()));
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5 lg:items-start">
      <Panel title="Envios nos últimos 14 dias" className="lg:col-span-3">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ left: -18, right: 4 }}>
              <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={8} />
              <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={tooltipStyle} formatter={(x: number) => [formatInt(x), "Envios"]} />
              <Bar dataKey="shipments" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title="Produtos mais enviados" className="lg:col-span-2">
        {summary.products.length === 0 ? <Empty text="Nenhum produto enviado ainda." /> : (
          <ul className="-my-2 divide-y divide-border">
            {summary.products.map((p) => (
              <li key={p.name} className="flex items-center gap-3 py-2">
                <ProductThumb src={p.image_url} alt={p.name} className="h-10 w-10" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</p>
                <p className="shrink-0 text-right text-xs text-muted-foreground"><span className="block font-mono text-sm font-bold text-foreground">{formatInt(p.units)} un.</span>{formatInt(p.orders)} envio(s)</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
