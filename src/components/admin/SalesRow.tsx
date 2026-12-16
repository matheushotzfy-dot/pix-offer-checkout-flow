import { DeliveryConfirmation } from "./DeliveryConfirmation";
import { useState } from "react";
import { ChevronDown, Copy, Gift, Mail, MapPin, Phone, Plus, Truck, Hash, IdCard } from "lucide-react";
import { ClientAvatar } from "@/components/ClientAvatar";
import { brl, brtDateTime, offerLabel } from "@/lib/admin/format";
import { colorsSummary, hasUmbrellaBump, kitOrderLabel, umbrellaBumpPriceCents, hasFiveBump, umbrella5PriceCents, fiveOrderLabel, orderBaseUnits, baseOrderColors } from "@/data/product";
import {
  OFFER_BASE_CENTS,
  UPSELL_BOTTLE_CENTS,
  UPSELL_SPRAY_CENTS,
  shippingFromOrder,
} from "@/lib/admin/orderExtras";
import { cn } from "@/lib/utils";

export interface SalesOrder {
  id: string;
  created_at: string;
  status: string;
  delivered_at?: string | null;
  offer_type: string;
  quantity: number;
  colors?: string[] | null;
  amount_cents: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  customer_cpf: string;
  address_city: string;
  address_state: string;
  utm_source: string | null;
  utm_campaign: string | null;
  provider_order_id: string | null;
  upsell_bottle: boolean | null;
  upsell_clarinha: boolean | null;
  /** Order bump do Kit Ritual Completo (R$ 29,99) no checkout. */
  upsell_kit?: boolean | null;
  /** Kit Ritual aceito na oferta relâmpago por R$ 19,99, ao gerar o PIX. */
  upsell_kit_flash?: boolean | null;
  upsell_kit5?: boolean | null;
  upsell_kit5_flash?: boolean | null;
  /** Spray Firminha aceito na Oferta Dois, ao gerar o PIX. */
  upsell_spray?: boolean | null;
  brush_units?: number | null;
  brush_mode?: string | null;
  /** Pedido filho da oferta pós-PIX (histórico). */
  postsell_kit?: boolean | null;
  /** Pedido do Spray Firminha (oferta pós-PIX), criado como filho. */
  postsell_spray?: boolean | null;
  parent_order_id?: string | null;
  shipping_method: string | null;
}


/**
 * Oferta pós-PIX (Spray Firminha) agregada ao pedido do cliente.
 * `generated` = gerou o PIX · `paid` = pagou de fato.
 */
export interface KitInfo {
  generated: boolean;
  paid: boolean;
  cents: number;
  at: string;
  kitOrderId: string;
}

export interface SalesRowProps {
  order: SalesOrder;
  /** Kit pós-PIX vinculado a este pedido, quando existir. */
  kit?: KitInfo;
  onCopy: (value: string, label?: string) => void;
}


const STATUS_STYLE: Record<string, string> = {
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
  waiting_payment: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
  refunded: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/35",
  expired: "bg-stone/20 text-stone border-stone/30",
  failed: "bg-destructive/15 text-destructive border-destructive/35",
};

const STATUS_LABEL: Record<string, string> = {
  paid: "Pago",
  pending: "Pendente",
  waiting_payment: "Pendente",
  refunded: "Reembolsado",
  expired: "Expirado",
  failed: "Falhou",
};

export const StatusBadge = ({ status }: { status: string }) => {
  const s = (status || "").toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap",
        STATUS_STYLE[s] || "bg-ink/10 text-ink border-ink/20",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full bg-current",
          (s === "waiting_payment" || s === "pending") && "animate-pulse",
        )}
      />
      {STATUS_LABEL[s] || status}
    </span>
  );
};

const Detail = ({
  icon,
  label,
  value,
  onCopy,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onCopy?: () => void;
}) => (
  <div className="rounded-2xl border border-ink/10 bg-surface-soft/50 px-3 py-2.5">
    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-stone">
      {icon}
      {label}
    </p>
    <div className="mt-1 flex items-center gap-2">
      <p className="text-[12px] font-medium text-ink break-all">{value || "—"}</p>
      {onCopy && value && (
        <button onClick={onCopy} className="-m-2 inline-grid min-h-10 min-w-10 place-items-center text-stone transition-colors hover:text-ink" title={`Copiar ${label}`} aria-label={`Copiar ${label}`}>
          <Copy className="h-3 w-3" />
        </button>
      )}
    </div>
  </div>
);

/** Linha da tabela de vendas com painel de detalhes expansível. */
export const SalesRow = ({ order: r, kit, onCopy }: SalesRowProps) => {
  const [open, setOpen] = useState(false);
  const isKit = r.postsell_kit === true || r.postsell_spray === true || r.offer_type === "kit" || r.offer_type === "spray";
  const shipping = shippingFromOrder(r);
  const base = OFFER_BASE_CENTS[r.offer_type] ?? 0;
  const isPaid = r.status === "paid";
  /** Valor do Kit Ritual conforme a porta de entrada (bump R$ 29,99 ou relâmpago R$ 19,99). */
  const kitRitualCents = umbrellaBumpPriceCents(r);
  /** Total real do cliente: pedido + oferta pós-PIX paga. */
  const grandTotalCents = r.amount_cents + (kit?.paid ? kit.cents : 0);




  return (
    <>
      <tr
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "cursor-pointer border-t border-ink/5 transition-colors",
          open ? "bg-cobalt-soft/60" : "hover:bg-surface-soft/60",
        )}
      >
        <td className="py-3 px-3 whitespace-nowrap">
          <div className="flex items-center gap-2">
            <ChevronDown
              className={cn("h-3.5 w-3.5 text-stone transition-transform", open && "rotate-180 text-cobalt")}
            />
            <span className="font-mono text-[11px] text-stone">{brtDateTime(r.created_at)}</span>
          </div>
        </td>
        <td className="py-3 px-3"><StatusBadge status={r.status} />{r.delivered_at && <p className="mt-1 text-xs text-primary">Entregue</p>}</td>
        <td className="py-3 px-3">
          <div className="flex items-center gap-2.5">
            <ClientAvatar name={r.customer_name} className="h-8 w-8 text-[11px] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-ink truncate max-w-[170px]">{r.customer_name}</p>
              {kit ? (
                <p
                  className={cn(
                    "mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide whitespace-nowrap",
                    kit.paid
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-honey/50 bg-honey/20 text-ink",
                  )}
                  title={kit.paid ? "Spray Firminha pago" : "Gerou o PIX do Spray Firminha, ainda não pago"}
                >
                  <Gift className="h-3 w-3" />
                  {kit.paid ? `+ Spray Firminha ${brl(kit.cents)}` : "Gerou Spray Firminha"}
                </p>
              ) : null}
              <p className="text-[11px] text-stone truncate max-w-[170px]">{r.customer_email}</p>
            </div>
          </div>
        </td>

        <td className="py-3 px-3">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
              isKit ? "border-honey/45 bg-honey/20 text-ink" : "border-ink/10 bg-ink/5 text-ink",
            )}
          >
            {isKit && <Gift className="h-3 w-3" />}
            {offerLabel(r.offer_type)}
            {!isKit && <span className="text-stone font-normal">· {orderBaseUnits(r)} un.</span>}
          </span>
          {!isKit && colorsSummary(baseOrderColors(r)) && (
            <p className="mt-1 text-[10px] text-stone whitespace-nowrap">{colorsSummary(baseOrderColors(r))}</p>
          )}
        </td>
        <td className="py-3 px-3">
          {r.upsell_bottle || r.upsell_kit || hasFiveBump(r) || r.upsell_spray || (r.brush_units ?? 0) > 0 || isKit || kit ? (
            <span className="inline-flex flex-wrap items-center gap-1">
              {r.upsell_bottle && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-cobalt/10 text-cobalt-shadow border-cobalt/30">
                  <Plus className="h-3 w-3" /> Tubo
                </span>
              )}
              {r.upsell_kit && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-primary/10 text-primary border-primary/30">
                  <Plus className="h-3 w-3" /> {hasUmbrellaBump(r) ? "3 guarda-chuvas estampados" : "Kit Casa Seca (histórico)"} · {r.upsell_kit_flash ? "Relâmpago" : "Checkout"} · {brl(kitRitualCents)}
                </span>
              )}
              {hasFiveBump(r) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-primary/10 text-primary border-primary/30">
                  <Plus className="h-3 w-3" /> 5 guarda-chuvas estampados · {r.upsell_kit5_flash ? "Relâmpago" : "Checkout"} · {brl(umbrella5PriceCents(r))}
                </span>
              )}
              {r.upsell_spray && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-cobalt/10 text-cobalt-shadow border-cobalt/30">
                  <Plus className="h-3 w-3" /> Spray
                </span>
              )}
              {(r.brush_units ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-primary/10 text-primary border-primary/30">
                  <Plus className="h-3 w-3" /> {r.brush_units} escova{r.brush_units === 1 ? "" : "s"}
                  {r.brush_mode?.endsWith("flash") ? " ⚡" : ""}
                </span>
              )}
              {kit && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border",
                    kit.paid
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                      : "bg-honey/20 text-ink border-honey/45",
                  )}
                >
                  <Gift className="h-3 w-3" /> {kit.paid ? "Spray pago" : "Spray gerado"}
                </span>
              )}
              {isKit && !kit && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-honey/20 text-ink border-honey/45">
                  <Gift className="h-3 w-3" /> Pós-PIX
                </span>
              )}
            </span>
          ) : (
            <span className="text-[11px] text-stone">—</span>
          )}

        </td>

        <td className="py-3 px-3">
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap",
              shipping.kind === "sedex"
                ? "bg-honey/20 text-ink border-honey/40"
                : shipping.kind === "unknown"
                  ? "bg-ink/5 text-stone border-ink/10"
                  : "bg-ink/5 text-ink border-ink/15",
            )}
          >
            <Truck className="h-3 w-3" /> {shipping.label}
          </span>
        </td>
        <td className="py-3 px-3 text-right whitespace-nowrap">
          <span className={cn("font-mono font-bold", isPaid ? "text-emerald-600 dark:text-emerald-300" : "text-ink")}>
            {brl(grandTotalCents)}
          </span>
          {kit?.paid && (
            <p className="text-[10px] text-stone font-mono">
              {brl(r.amount_cents)} + {brl(kit.cents)} kit
            </p>
          )}
        </td>

        <td className="py-3 px-3 text-[12px]">
          <p className="text-ink truncate max-w-[130px]">{r.address_city}</p>
          <p className="text-stone">{r.address_state}</p>
        </td>
        <td className="py-3 px-3 text-[11px]">
          <p className="text-ink truncate max-w-[130px]">{r.utm_source || "—"}</p>
          <p className="text-stone truncate max-w-[130px]">{r.utm_campaign || ""}</p>
        </td>
      </tr>

      {open && (
        <tr className="border-t border-ink/5 bg-cobalt-soft/30">
          <td colSpan={9} className="px-4 py-4">
            <div className="mb-4"><DeliveryConfirmation orderId={r.id} status={r.status} deliveredAt={r.delivered_at} /></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Detail
                icon={<Mail className="h-3 w-3" />}
                label="E-mail"
                value={r.customer_email}
                onCopy={() => onCopy(r.customer_email, "E-mail")}
              />
              <Detail
                icon={<Phone className="h-3 w-3" />}
                label="Telefone"
                value={r.customer_phone}
                onCopy={() => onCopy(r.customer_phone, "Telefone")}
              />
              <Detail
                icon={<IdCard className="h-3 w-3" />}
                label="CPF"
                value={r.customer_cpf}
                onCopy={() => onCopy(r.customer_cpf, "CPF")}
              />
              <Detail
                icon={<MapPin className="h-3 w-3" />}
                label="Cidade / UF"
                value={`${r.address_city} · ${r.address_state}`}
              />
              <Detail
                icon={<Hash className="h-3 w-3" />}
                label="ID do pedido"
                value={r.id}
                onCopy={() => onCopy(r.id, "ID do pedido")}
              />
              <Detail
                icon={<Hash className="h-3 w-3" />}
                label="ID no gateway"
                value={r.provider_order_id || "—"}
                onCopy={r.provider_order_id ? () => onCopy(r.provider_order_id as string, "ID no gateway") : undefined}
              />
              {r.parent_order_id && (
                <Detail
                  icon={<Gift className="h-3 w-3" />}
                  label="Pedido original (mesma remessa)"
                  value={r.parent_order_id}
                  onCopy={() => onCopy(r.parent_order_id as string, "ID do pedido original")}
                />
              )}
              {kit && (
                <Detail
                  icon={<Gift className="h-3 w-3" />}
                  label={kit.paid ? "Spray Firminha (pago)" : "Spray Firminha (PIX gerado)"}
                  value={`${brl(kit.cents)} · ${brtDateTime(kit.at)} · ${kit.kitOrderId}`}
                  onCopy={() => onCopy(kit.kitOrderId, "ID do pedido do spray")}
                />
              )}

              <div className="rounded-2xl border border-ink/10 bg-surface-soft/50 px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Composição do valor</p>
                <ul className="mt-1 space-y-0.5 text-[12px] text-ink">
                  <li className="flex justify-between gap-3">
                    <span className="text-stone">{offerLabel(r.offer_type)}</span>
                    <span className="font-mono">{brl(base)}</span>
                  </li>
                  {r.upsell_bottle && (
                    <li className="flex justify-between gap-3">
                      <span className="text-stone">+ item extra</span>
                      <span className="font-mono">{brl(UPSELL_BOTTLE_CENTS)}</span>
                    </li>
                  )}
                  {r.upsell_kit && (
                    <li className="flex justify-between gap-3">
                      <span className="text-stone">
                        {kitOrderLabel(r)}{r.upsell_kit_flash ? " (relâmpago)" : ""}
                      </span>
                      <span className="font-mono">{brl(kitRitualCents)}</span>
                    </li>
                  )}
                  {hasFiveBump(r) && (
                    <li className="flex justify-between gap-3">
                      <span className="text-stone">{fiveOrderLabel(r)}{r.upsell_kit5_flash ? " (relâmpago)" : ""}</span>
                      <span className="font-mono">{brl(umbrella5PriceCents(r))}</span>
                    </li>
                  )}
                  {r.upsell_spray && (
                    <li className="flex justify-between gap-3">
                      <span className="text-stone">Spray Firminha 250ml</span>
                      <span className="font-mono">{brl(UPSELL_SPRAY_CENTS)}</span>
                    </li>
                  )}
                  <li className="flex justify-between gap-3">
                    <span className="text-stone">Frete {shipping.label}</span>
                    <span className="font-mono">{brl(shipping.cents)}</span>
                  </li>
                  {kit && (
                    <li className="flex justify-between gap-3">
                      <span className={kit.paid ? "text-stone" : "text-stone/70 line-through"}>
                        Spray Firminha pós-PIX {kit.paid ? "" : "(não pago)"}
                      </span>
                      <span className="font-mono">{brl(kit.cents)}</span>
                    </li>
                  )}
                  <li className="flex justify-between gap-3 border-t border-ink/10 pt-1 font-bold">
                    <span>Total</span>
                    <span className="font-mono">{brl(grandTotalCents)}</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-ink/10 bg-surface-soft/50 px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone">Origem</p>
                <p className="mt-1 text-[12px] text-ink">{r.utm_source || "direto"}</p>
                <p className="text-[11px] text-stone break-all">{r.utm_campaign || "sem campanha"}</p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
};

export default SalesRow;
