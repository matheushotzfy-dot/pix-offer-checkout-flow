import { CheckCircle2 } from "lucide-react";
import { TRACKING_ORIGIN } from "@/lib/serviceUrls";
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
  if (s.status === "delivered") return <><p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />Entregue em {formatDateTime(s.delivered_at!)}</p><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></>;
  return <><DeliveryConfirmation compact orderId={s.id} status="paid" /><IssueRefundButton orderId={s.id} trackingCode={s.tracking_code} /></>;
};

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</dt>
    {children}
  </div>
);

const Shipment = ({ s, storeName }: { s: AdminShipment; storeName?: (id: string) => string }) => {
  const items: ShipmentItem[] = s.items?.length ? s.items : [{ name: s.product_name, quantity: s.quantity, image_url: null }];
  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-muted/40 px-4 py-2.5">
        <a href={`${TRACKING_ORIGIN}/rastreio/${s.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono text-sm font-extrabold tracking-wide text-primary hover:underline">{s.tracking_code}</a>
        <CopyButton value={s.tracking_code} label={`Copiar código ${s.tracking_code}`} />
        <StatusPill status={s.status} />
        <span className="ml-auto text-xs text-muted-foreground">Recebido em {formatDateTime(s.created_at)}</span>
      </div>
      <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_12.5rem] lg:items-center lg:gap-6">
        <ul className="space-y-2.5">
          {items.map((item, i) => (
            <li key={`${item.name}-${i}`} className="flex items-center gap-3">
              <ProductThumb src={item.image_url} alt={item.name} className="h-12 w-12" />
              <span className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug">{item.name}</span>
              <span className="shrink-0 rounded-md bg-primary/10 px-2 py-1 font-mono text-xs font-bold text-primary">{formatInt(item.quantity)}×</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Fact label="Quantidade"><dd className="font-mono font-bold">{formatInt(s.quantity)} un.</dd></Fact>
          <Fact label="Valor"><dd className="font-mono">{s.amount_cents != null ? formatBRL(s.amount_cents) : "—"}</dd></Fact>
          <Fact label="Cliente"><dd className="break-words leading-snug">{s.customer_name}</dd><dd className="text-xs text-muted-foreground">{s.address_city}/{s.address_state}</dd></Fact>
          <div className="min-w-0">
            {storeName && <Fact label="Usuário"><dd className="break-words font-bold leading-snug">{storeName(s.store_id)}</dd></Fact>}
            {s.external_reference && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Pedido {s.external_reference}</p>}
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 lg:flex-col lg:items-stretch lg:border-0 lg:pt-0 [&>button]:flex-1 lg:[&>button]:flex-none">
          <Actions s={s} />
        </div>
      </div>
    </li>
  );
};

/** Envios com foto, produto, quantidade, código de rastreio e as ações de entrega e reembolso. */
export const OrdersTable = ({ rows, storeName }: OrdersTableProps) => (
  <ul className="space-y-3" aria-label="Envios">
    {rows.map((s) => <Shipment key={s.id} s={s} storeName={storeName} />)}
  </ul>
);
