import { hasFiveBump, hasPrintedBump, umbrella5PriceCents, umbrellaBumpPriceCents, type UmbrellaBumpOrder } from "./umbrella-bump.ts";
import { netValueFromCents } from "./net-value.ts";

export interface KitMetricOrder extends UmbrellaBumpOrder {
  status?: string; is_test?: boolean; parent_order_id?: string | null;
  postsell_kit?: boolean; postsell_spray?: boolean;
}

/** Paid-order observations, not a controlled experiment or accounting profit. */
export function printedKitMetrics(input: KitMetricOrder[]) {
  const orders = input.filter(o => !o.is_test && !o.parent_order_id && !o.postsell_kit && !o.postsell_spray);
  return (["trio", "five"] as const).map(id => {
    const has = id === "five" ? hasFiveBump : hasPrintedBump;
    const price = id === "five" ? umbrella5PriceCents : umbrellaBumpPriceCents;
    const withKit = orders.filter(has);
    const paid = withKit.filter(o => o.status === "paid");
    const without = orders.filter(o => !has(o));
    const paidWithout = without.filter(o => o.status === "paid");
    const avg = (list: KitMetricOrder[]) => list.length ? list.reduce((s,o) => s + (o.amount_cents ?? 0),0) / list.length : 0;
    const gross = paid.reduce((s,o) => s + price(o),0);
    // The fixed transaction fee is already charged once on the whole order.
    const netAdded = paid.reduce((s,o) => s + Math.round((netValueFromCents(o.amount_cents ?? 0) - netValueFromCents((o.amount_cents ?? 0) - price(o))) * 100),0);
    const flash = (o: KitMetricOrder) => id === "five" ? o.upsell_kit5_flash === true : o.upsell_kit_flash === true;
    return { id, orders: withKit.length, paid: paid.length, paidWithout: paidWithout.length,
      takeRate: orders.length ? withKit.length / orders.length : 0,
      conversion: withKit.length ? paid.length / withKit.length : 0,
      conversionWithout: without.length ? paidWithout.length / without.length : 0,
      ticketWith: avg(paid), ticketWithout: avg(paidWithout),
      gross, netAdded, bumpPaid: paid.filter(o => !flash(o)).length, flashPaid: paid.filter(flash).length,
      bumpGross: paid.filter(o => !flash(o)).reduce((s,o) => s + price(o),0),
      flashGross: paid.filter(flash).reduce((s,o) => s + price(o),0) };
  });
}