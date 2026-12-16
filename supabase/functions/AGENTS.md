# Tracking platform rules

- This project is the tracking platform for sellers (store checkout retired, code kept unrouted; `create-order`, `generate-pix`, `create-postsell` refuse via `STORE_CHECKOUT_CLOSED`): seller orders enter the existing `orders` table through `track-ingest` + `consume_credit_and_create_order`, never a separate shipments table, because tracking, delivery confirmation, refunds and e-mails must run on one unchanged engine.
- Seller payloads are validated only by `_shared/seller-order.ts` (pure, no deps, tested from `src/test`); products live in `orders.items` and are read through `sellerItems()` in `_shared/shipping-brand.ts`, because tracking, e-mails and refunds must show exactly what the store sent and only https photos.
- Seller orders are inserted paid with `purchase_event_sent_at`/UTMify markers pre-filled, because that stamp starts the tracking timeline and blocks the retired store's Meta/UTMify dispatch.
- Tracking never consolidates orders that have a `store_id`, because one CPF can buy from different sellers.
- Sellers read their orders only through the `store_orders`/`store_order_stats` RPCs, never `orders` directly, because rows hold the refund access token and other sensitive columns; wallet balance changes only inside service-role RPCs.
- Credit purchases settle in `credits-webhook`/`credits-purchase` after re-querying VeoPag (`_shared/veopag-credits.ts`); `veopag-webhook` stays for legacy store orders, because the two payment flows must not share a callback.
- Platform pages use the `.theme-pro` scope appended to `src/index.css`; tracking and refund pages keep the base tokens, because carriers rely on the tracking screen staying visually identical.
- No backend rate limiting in functions or RPCs (platform guidance); public addresses derive from `VITE_SUPABASE_URL`/`SITE_URL`, never a literal domain.
