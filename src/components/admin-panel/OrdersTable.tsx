import { CheckCircle2 } from "lucide-react";
import { CopyButton } from "@/components/docs/DocsWidgets";
import { DeliveryConfirmation } from "@/components/admin/DeliveryConfirmation";
import { formatBRL, formatDateTime, formatInt, type AdminShipment, type ShipmentItem } from "@/lib/adminData";
import { StatusPill } from "./KpiCard";
import { IssueRefundButton } from "./IssueRefundButton";
import { ProductThumb } from "./ProductThumb";

export interface OrdersTableProps { rows: AdminShipment[]; storeName?: (id: string) => string }

const Actions = ({ s }: { s: AdminShipment }) => {
  if (s.status === "returned") return <p className="text-xs font-semibold text-muted-foreground">{s.refund_status === "completed" ? "Reembolso pago" : s.refund_status ? "Reembolso emitido, a pagar" : "Cancelado"}</p>;
  // O reembolso continua disponível depois da entrega; só a entrega não se repete.
  if (s.status === "delivered") return <><p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><CheckCircle2 className="h-3.5 w-3.5" />Entregue em {formatDateTime(s.delivered_at!)}</p><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></>;
  return <><DeliveryConfirmation compact orderId={s.id} status="paid" /><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></>;
};

const Label = ({ children }: { children: React.ReactNode }) => <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{children}</span>;

const Shipment = ({ s, storeName }: { s: AdminShipment; storeName?: (id: string) => string }) => {
  const items: ShipmentItem[] = s.items?.length ? s.items : [{ name: s.product_name, quantity: s.quantity, image_url: null }];
  return (
    <li className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ProductThumb src={items[0].image_url} alt={items[0].name} />
        <div className="min-w-0 flex-1">
          <ul className="space-y-0.5">
            {items.map((item, i) => (
              <li key={`${item.name}-${i}`} className="flex gap-2 text-sm">
                <span className="shrink-0 font-mono font-bold text-primary">{formatInt(item.quantity)}×</span>
                <span className="min-w-0 break-words font-semibold">{item.name}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <a href={`/rastreio/${s.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono text-sm font-bold text-primary hover:underline">{s.tracking_code}</a>
            <CopyButton value={s.tracking_code} label={`Copiar código ${s.tracking_code}`} />
            <StatusPill status={s.status} />
          </div>
          {s.external_reference && <p className="mt-1 truncate text-[11px] text-muted-foreground">Pedido {s.external_reference}</p>}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4 lg:w-[46%] lg:shrink-0">
        <div className="min-w-0"><dt><Label>Quantidade</Label></dt><dd className="font-mono font-bold">{formatInt(s.quantity)} un.</dd></div>
        <div className="min-w-0"><dt><Label>Valor</Label></dt><dd className="font-mono">{s.amount_cents != null ? formatBRL(s.amount_cents) : "—"}</dd></div>
        <div className="min-w-0"><dt><Label>Cliente</Label></dt><dd className="truncate">{s.customer_name}</dd><dd className="truncate text-xs text-muted-foreground">{s.address_city}/{s.address_state}</dd></div>
        <div className="min-w-0"><dt><Label>{storeName ? "Usuário" : "Recebido"}</Label></dt>{storeName && <dd className="truncate font-bold">{storeName(s.store_id)}</dd>}<dd className="text-xs text-muted-foreground">{formatDateTime(s.created_at)}</dd></div>
      </dl>
      <div className="flex flex-wrap items-center gap-2 lg:w-52 lg:shrink-0 lg:flex-col lg:items-stretch"><Actions s={s} /></div>
    </li>
  );
};

/** Envios com foto, produto, quantidade, código de rastreio e as ações de entrega e reembolso. */
export const OrdersTable = ({ rows, storeName }: OrdersTableProps) => (
  <ul className="-my-4 divide-y divide-border" aria-label="Envios">
    {rows.map((s) => <Shipment key={s.id} s={s} storeName={storeName} />)}
  </ul>
);
