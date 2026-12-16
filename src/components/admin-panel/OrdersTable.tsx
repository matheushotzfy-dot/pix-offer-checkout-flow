import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/components/docs/DocsWidgets";
import { DeliveryConfirmation } from "@/components/admin/DeliveryConfirmation";
import { formatBRL, formatDateTime, formatInt, type AdminShipment } from "@/lib/adminData";
import { StatusPill } from "./KpiCard";
import { IssueRefundButton } from "./IssueRefundButton";

export interface OrdersTableProps { rows: AdminShipment[]; storeName?: (id: string) => string }
const th = "px-3 py-2 first:pl-5 last:pr-5";
const td = "px-3 py-3 align-top first:pl-5 last:pr-5";

const Actions = ({ s }: { s: AdminShipment }) => {
  if (s.status === "returned") return <p className="text-xs font-semibold text-muted-foreground">{s.refund_status === "completed" ? "Reembolso pago" : s.refund_status ? "Reembolso emitido, a pagar" : "Cancelado"}</p>;
  // O reembolso continua disponível depois da entrega; só a entrega não se repete.
  if (s.status === "delivered") return <div className="flex flex-wrap items-center gap-2"><p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><CheckCircle2 className="h-3.5 w-3.5" />Entregue em {formatDateTime(s.delivered_at!)}</p><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></div>;
  return <div className="flex flex-wrap gap-2"><DeliveryConfirmation compact orderId={s.id} status="paid" /><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></div>;
};

/** Envios com código de rastreio, quantidade e as ações de entrega e reembolso. */
export const OrdersTable = ({ rows, storeName }: OrdersTableProps) => (
  <div className="-mx-5 overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
        <tr>{["Data", "Código", ...(storeName ? ["Usuário"] : []), "Produto", "Qtd.", "Cliente", "Valor", "Situação", "Ações"].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((s) => (
          <tr key={s.id} className="hover:bg-muted/40">
            <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>{formatDateTime(s.created_at)}</td>
            <td className={td}>
              <div className="flex items-center gap-2">
                <a href={`/rastreio/${s.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono font-bold text-primary hover:underline">{s.tracking_code}</a>
                <CopyButton value={s.tracking_code} label={`Copiar código ${s.tracking_code}`} />
              </div>
              {s.external_reference && <p className="mt-1 max-w-[160px] truncate text-[11px] text-muted-foreground">Pedido {s.external_reference}</p>}
            </td>
            {storeName && <td className={cn(td, "font-bold")}>{storeName(s.store_id)}</td>}
            <td className={cn(td, "max-w-[180px] truncate")}>{s.product_name}</td>
            <td className={cn(td, "font-mono")}>{formatInt(s.quantity)}</td>
            <td className={td}><p>{s.customer_name}</p><p className="text-xs text-muted-foreground">{s.address_city}/{s.address_state}</p></td>
            <td className={cn(td, "whitespace-nowrap font-mono")}>{s.amount_cents != null ? formatBRL(s.amount_cents) : "—"}</td>
            <td className={td}><StatusPill status={s.status} /></td>
            <td className={td}><Actions s={s} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
