import { Package } from "lucide-react";
import { offers, UPSELL_KIT, UPSELL_KIT5, legacyKitImage, brushImage, formatBRL } from "@/data/product";
import type { RefundPurchase } from "@/lib/refund";
export interface RefundProductsProps { purchase: RefundPurchase }
export function RefundProducts({ purchase }: RefundProductsProps) {
  return <section aria-label="Produtos da compra" className="space-y-4 border-y border-border py-5">
    <div className="flex items-center justify-between gap-3"><h2 className="font-display font-bold text-foreground">Sua compra</h2><span className="font-mono text-sm text-muted-foreground">#{purchase.code}</span></div>
    {purchase.items.map((item, index) => {
      const image = item.image_url ? item.image_url : item.kind === "umbrella_printed" ? (item.offer_id === "five" ? UPSELL_KIT5.image : UPSELL_KIT.image) : item.kind === "kit_ritual" ? legacyKitImage : item.kind === "brush" ? brushImage(item.quantity) : item.kind === "legacy" ? null : offers.find(o => o.id === item.offer_id)?.image;
      return <div key={`${item.kind}-${index}`} className="flex items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {image ? <img src={image} alt={item.title} className="h-full w-full object-contain p-1" /> : <Package className="h-8 w-8 text-muted-foreground" />}
        </div>
        <div className="min-w-0"><p className="text-sm font-bold leading-relaxed">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}{typeof item.unit_amount_cents === "number" ? ` · ${formatBRL(item.unit_amount_cents)} cada` : ""}</p>{item.description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>}{item.colors && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.colors}</p>}</div>
      </div>;
    })}
    <div className="flex justify-between border-t border-border pt-4 text-sm"><span>Valor total da compra</span><strong className="font-display text-primary">{formatBRL(purchase.amount_cents)}</strong></div>
  </section>;
}