# Project rules

- Refund lookup exposes only purchase items/totals and issues a 30-minute signed capability; destructive submission also requires the high-entropy order access token delivered to the saved email, atomically persists a unique request and cancels the order, while only authenticated admins may record an actual repayment, because public CPF/short codes must not authorize cancellation or masquerade as money returned.
- Refund items are reconstructed per transaction by `_shared/refund-rules.ts`, not by consolidated tracking shipments, because separate purchases must not be cancelled or refunded together accidentally.
- Refund website access restores the existing per-order checkout token or validates an original purchase link on the server; never derive ownership from CPF/code or depend on a new email, because email sending can be disabled.
- Public CPF/code refund intake is stored separately from authoritative refunds and never cancels, sends mail, blocks delivery or suppresses absence refunds; an authenticated admin approves it under the order lock before manual repayment, because a lookup is not proof of ownership.
- Refund eligibility blocks persisted cancellations, not predicted dates; cancellation RPCs recheck payment references under an order lock, because forecasts alone are not proof of an issued refund.

- All production mail uses `_shared/site-email.ts` and Twilio only; authenticate internal/cron/admin send callers through `_shared/email-auth.ts`, because public order identifiers must not authorize mail dispatch or recipient overrides.
- Hourly schedules run only `tracking-status-update` and `delivery-simulation-cron`; no PIX reminders, no test orders, because the owner allows only creation, transit, absence and refund mail.
- PIX reminders are off (410); if revived, time them from pix_generated_at with expiring claims and an unpaid recheck, because five minutes start at code generation.
- Tracking email deduplicates by milestone key rather than a once-ever stamp and includes confirmed delivery, because customers need subsequent progress without repeated identical updates.
- One-off status broadcasts use a fixed campaign cutoff, expiring per-order claims and a separate sent marker; include paid purchases and paid-origin refunds, because normal milestone emails must not suppress the requested historical update.
- Email sends use `_shared/email-headers.ts`: transactional mail has no list unsubscribe, reminders keep mailto opt-out without RFC 8058 one-click until a real HTTPS POST endpoint exists, because tracking URLs and mailto cannot implement one-click unsubscribe.
- The order-confirmation subject, HTML and text live only in `_shared/order-email-content.ts`, imported by `send-order-email` and `twilio-email-test`; change the message there, because production and deliverability tests must use identical content.

- The tongue-brush bump/flash offers are gated by `BRUSH_OFFERS_ENABLED` (src/data/product.ts and create-order) and priced only in `supabase/functions/_shared/brush-pricing.ts`, which the site re-exports and tests import, because the server reprices brushes from the gel quantity and must stay in sync with the UI.
- Legacy order bumps are gated by `ORDER_BUMPS_ENABLED` in both `src/data/product.ts` and `supabase/functions/create-order` (plus `create-postsell`); keep the bump code intact and flip both flags together, because the server must ignore bump fields the browser sends while they are off.
- The kit bump (checkout bump + flash offer only for buyers who did not tick it) is gated separately by `KIT_BUMP_ENABLED` in `src/data/product.ts` and `create-order`; flip both together, because the server prices the kit and must reject it when off.
- Offer prices live in `src/data/product.ts` (UI) and are re-validated in `create-order` `OFFER_DEFS` and `_shared/shipping-brand.ts`; change all three together, because the server reprices orders and e-mails resolve offers by price.
- Offers differ by `quantity` (number of product kits); server-side code resolves an order's offer by `offer_type`, then by price (offer + shipping), then by base quantity, because historical orders folded order-bump units into `quantity`.
- Edge functions build public links and e-mail images from `SITE_URL` in `_shared/shipping-brand.ts` (env `PUBLIC_SITE_URL`, falling back to the project URL); never hardcode a domain in a function, because the project was remixed from another store's domain.
- E-mail product images are plain JPGs in `public/email/` (public storage buckets are blocked on this backend); app images use Lovable Assets pointers in the current product's folder under `src/assets/` (imported only through `src/data/product.ts`), because swapping products should touch one data file.
- Meta Pixel inits once with `{agent: "lovable"}`; browser mirrors CAPI with the same id (IC at checkout open, AddPaymentInfo `api_<order>` from generate-pix, Purchase `purchase_<order>` from webhooks); test_event_code only on test traffic, so real sales never land in Test Events.
- The browser pixel id is the `META_PIXEL_ID` constant in `src/lib/pixel.ts` (empty means no pixel loads; legacy cache keys are purged); the CAPI reads pixel/token from `configurations` first, so change both together when the pixel changes, because a stale cached id kept firing a previous store's pixel.
- Gateway and Meta credentials live in the admin-only `configurations` table, which every function reads before env secrets, so the panel can rotate them without redeploys.
- Fruitfy bodies come from `_shared/fruitfy-payload.ts`, never mutating orders, so store mail keeps real recipients.
- `index.html` inline scripts reference the backend via `%VITE_SUPABASE_URL%` / `%VITE_SUPABASE_PUBLISHABLE_KEY%`, never a literal project URL, because remixes kept pointing at the previous store's backend.
- Product colors are one entry per unit in `orders.colors` (text[]), validated only by `supabase/functions/_shared/product-colors.ts` (re-exported by the site), because the server must reject colors the store does not sell and e-mails/tracking summarise the same list.
- Umbrella bump rules live in `_shared/umbrella-bump.ts`; new requests carry its offer ID, quantity includes the extra units and colors append its distinct colors, while legacy kit orders retain their base quantity, so historical purchases are never relabeled.
- Printed trio IDs are appended only by the umbrella bump helper and summarized by product-colors; base color validation stays limited to solid colors, and legacy offer IDs preserve old fulfillment and Meta attribution.
- Resolve printed bump prices from persisted totals against current base offers and allowed shipping amounts in `umbrellaBumpPriceCents`; never apply today's price to past purchases, because tracking, purchase attribution and admin revenue must retain the amount charged.
- ÁtomoPay reads `ATOMOPAY_API_KEY` from `configurations`, then env `STRIPE_LIVE_API_KEY`; its webhook verifies `x-brpagg-signature` with `STRIPE_WEBHOOK_SECRET`, re-reads `GET /sales/:id` and forwards to `veopag-webhook`, because bodies are untrusted.
- Gateways never get the real product name (`GATEWAY_PRODUCT_CODE` from `_shared/gateway-product.ts` in generate-pix); owner forbids it.

- Tracking calendars and regional stops live only in `_shared/tracking-timeline.ts` and `_shared/logistics-hubs.ts`, re-exported by the site; wall-clock dates use UTC methods, because browser timezones must not change the schedule.
- Delivery confirmation is separate from payment status; its admin-only RPC and automatic absence-refund RPC lock the same order and reject conflicting outcomes, because confirmed delivery must stop automatic cancellation without changing paid revenue.

- Detect and label five-print kits from persisted tail `colors`, accepting past sets to preserve history; flash kits via `flashKitsFor`.
- Mangofy/Flow webhooks re-read the charge via provider API before forwarding to `veopag-webhook`; postbacks are unsigned.

- Host routing: only `src/lib/host.ts` (`hostKind`) and the route tables in `src/App.tsx`; link with `consumerHomePath()`/`adminPath()`, never literal paths, because one build serves consumer domain, `painel.` and preview.
