import { formatBRL, formatDateTime, formatInt, type AdminData } from "@/lib/adminData";
import { cn } from "@/lib/utils";
import { Empty } from "./KpiCard";

const PIX_STATUS: Record<string, string> = { paid: "Pago", pending: "Pendente", expired: "Expirado", failed: "Falhou", canceled: "Cancelado" };
const TX_KIND: Record<string, string> = { consume: "Rastreio criado", refund: "Estorno", adjust: "Ajuste do admin", purchase: "Compra" };

const Row = ({ children }: { children: React.ReactNode }) => (
  <li className="flex items-center justify-between gap-4 py-3 text-sm">{children}</li>
);

export const PixTab = ({ data, storeId }: { data: AdminData; storeId: string }) => {
  const rows = data.purchases.filter((p) => p.store_id === storeId);
  if (!rows.length) return <Empty text="Nenhum PIX gerado." />;
  const total = rows.filter((p) => p.status === "paid").reduce((a, p) => a + p.amount_cents, 0);
  return (
    <div>
      <ul className="divide-y divide-border">{rows.map((p) => (
        <Row key={p.id}>
          <div className="min-w-0"><p className="font-semibold">{formatInt(p.credits)} créditos</p><p className="text-xs text-muted-foreground">{formatDateTime(p.created_at)}</p></div>
          <div className="text-right"><p className="font-mono font-semibold">{formatBRL(p.amount_cents)}</p>
            <p className={cn("text-xs font-semibold", p.status === "paid" ? "text-primary" : "text-muted-foreground")}>{PIX_STATUS[p.status] ?? p.status}</p></div>
        </Row>))}
      </ul>
      <p className="mt-2 flex justify-between border-t border-border pt-3 text-sm font-bold"><span>Total pago</span><span className="font-mono">{formatBRL(total)}</span></p>
    </div>
  );
};

export const CreditsTab = ({ data, storeId }: { data: AdminData; storeId: string }) => {
  const rows = data.transactions.filter((t) => t.store_id === storeId);
  if (!rows.length) return <Empty text="Nenhuma movimentação." />;
  return (
    <ul className="divide-y divide-border">{rows.map((t) => (
      <Row key={t.id}>
        <div className="min-w-0"><p className="font-semibold">{TX_KIND[t.kind] ?? t.kind}</p>
          <p className="truncate text-xs text-muted-foreground">{formatDateTime(t.created_at)}{t.note ? ` · ${t.note}` : ""}</p></div>
        <span className={cn("font-mono font-bold", t.amount > 0 ? "text-primary" : "text-foreground")}>{t.amount > 0 ? "+" : ""}{formatInt(t.amount)}</span>
      </Row>))}
    </ul>
  );
};

export const ShipmentsList = ({ data, storeId }: { data: AdminData; storeId: string }) => {
  const rows = data.shipments.filter((s) => s.store_id === storeId);
  if (!rows.length) return <Empty text="Nenhum rastreio entre os mais recentes da plataforma." />;
  return (
    <ul className="divide-y divide-border">{rows.map((s) => (
      <Row key={s.id}>
        <div className="min-w-0"><p className="font-mono text-xs font-bold text-primary">{s.tracking_code}</p>
          <p className="truncate font-semibold">{s.product_name}</p>
          <p className="truncate text-xs text-muted-foreground">{s.customer_name} · {s.address_city}/{s.address_state}</p></div>
        <div className="shrink-0 text-right"><p className="font-mono text-sm">{typeof s.amount_cents === "number" ? formatBRL(s.amount_cents) : "—"}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(s.created_at)}</p></div>
      </Row>))}
    </ul>
  );
};

export const LogsList = ({ data, storeId }: { data: AdminData; storeId: string }) => {
  const rows = data.logs.filter((l) => l.store_id === storeId);
  if (!rows.length) return <Empty text="Nenhuma requisição recebida." />;
  return (
    <ul className="divide-y divide-border">{rows.map((l) => (
      <Row key={l.id}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", l.status === "success" ? "bg-primary" : "bg-destructive")} aria-hidden />
          <p className="truncate">{l.status === "success" ? "Rastreio criado" : l.error_message ?? "Erro"}</p></div>
        <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
      </Row>))}
    </ul>
  );
};
