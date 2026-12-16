import type { printedKitMetrics } from "../../../supabase/functions/_shared/printed-kit-metrics";
import { brl, pct } from "@/lib/admin/format";
import { UPSELL_KIT, UPSELL_KIT5 } from "@/data/product";

export interface PrintedKitsMetricsProps { kits: ReturnType<typeof printedKitMetrics> }

export const PrintedKitsMetrics = ({ kits }: PrintedKitsMetricsProps) => (
  <section className="border-y border-border py-6">
    <h3 className="font-display text-xl text-foreground">Kits estampados · resultado das vendas</h3>
    <p className="mt-1 text-xs text-muted-foreground">Período selecionado · comparação observada, não prova de ganho causado pela oferta.</p>
    <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
      {kits.map(kit => (
        <div key={kit.id} className="min-w-0 border-l-2 border-primary pl-4">
          <div className="flex items-center gap-3">
            <img src={(kit.id === "five" ? UPSELL_KIT5 : UPSELL_KIT).image} alt="" className="h-16 w-16 shrink-0 object-contain" />
            <div className="min-w-0">
              <h4 className="font-display font-bold text-foreground">{kit.id === "five" ? UPSELL_KIT5.shortLabel : UPSELL_KIT.shortLabel}</h4>
              <p className="mt-1 text-xs text-muted-foreground">Checkout {brl((kit.id === "five" ? UPSELL_KIT5 : UPSELL_KIT).priceCents)} · Relâmpago {brl((kit.id === "five" ? UPSELL_KIT5 : UPSELL_KIT).flashPriceCents)}</p>
            </div>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{kit.paid} pagos / {kit.orders} pedidos · adesão {pct(kit.takeRate)}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt>Checkout</dt><dd>{kit.bumpPaid} pagos · {brl(kit.bumpGross)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Relâmpago</dt><dd>{kit.flashPaid} pagos · {brl(kit.flashGross)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Receita dos kits</dt><dd className="font-bold">{brl(kit.gross)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Ganho após taxa</dt><dd className="font-bold text-primary">{brl(kit.netAdded)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Ticket com / sem</dt><dd>{brl(kit.ticketWith)} / {brl(kit.ticketWithout)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Conversão com / sem</dt><dd>{pct(kit.conversion)} / {pct(kit.conversionWithout)}</dd></div>
          </dl>
          {!kit.paid && <p className="mt-3 text-xs text-muted-foreground">Ainda sem vendas pagas deste kit no período.</p>}
        </div>
      ))}
    </div>
    <p className="mt-4 text-xs text-muted-foreground">Ganho após taxa não é lucro: faltam custos dos produtos, envio adicional, anúncios e devoluções. A taxa fixa é cobrada uma vez por pedido.</p>
  </section>
);