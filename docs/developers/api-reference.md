# REST API Reference

All API endpoints live under `/api/*`, return JSON (except CSV exports and binary media streams), and return consistent `{ "error": "..." }` payloads on failures. Unknown `/api/*` paths return HTTP `404`.

## Public Storefront & Discovery

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/health` | Safe readiness probe (no secrets or raw DB errors) |
| `GET` | `/api/storefront/bootstrap` | Cached (`max-age=30, stale-while-revalidate=120`) theme, currencies, profile, FAQs |
| `GET` | `/api/storefront/home` | Featured hero/secondary bundles, categories, deals |
| `GET` | `/api/catalog/products` | Paginated search/filter (`search`, `category`, `brand`, `spec`, `deals`, `inStock`, `minPriceUsd`, `maxPriceUsd`, `sort`, `page`, `limit`) |
| `GET` | `/api/catalog/products/:slugOrSku` | Product details with live stock overlay |
| `GET` | `/api/builds/:slug` | Bundle definition, slot defaults, swap pools, extras |
| `POST` | `/api/builds/:slug/validate-swap` | Category-locked slot swap check |
| `POST` | `/api/builds/:slug/validate-config` | Full rule-engine validation |
| `GET` | `/api/shipping/methods` | Active shipping zones & rules |
| `POST` | `/api/shipping/quote` | Shipping quote by destination & cart items |
| `POST` | `/api/cart/quote` | Authoritative server-side cart/bundle/promo quote |
| `GET` | `/api/community/builds` | Public community builds |
| `GET` | `/api/builds/shared/:token` | Fetch shared build by token |
| `GET` | `/api/policies/:slug` | Legal document by slug |
| `GET` | `/api/media/:id` | Public WebP image stream (supports `?variant=thumb`) |
| `GET` | `/sitemap.xml` / `/robots.txt` / `/llms.txt` / `/.well-known/ard.json` | Dynamic SEO & machine-readable discovery |

## Checkout, Orders & Webhooks

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/orders/checkout` | Transactional stock reservation + Stripe Checkout Session creation |
| `POST` | `/api/orders/:orderNumber/retry-payment` | Retry unpaid checkout session |
| `POST` | `/api/orders/:orderNumber/cancel` | Verified cancellation + reservation release |
| `GET` | `/api/orders/track/:orderNumber?token=...` | Token-gated guest order tracking (never exposes data by order number alone) |
| `POST` | `/api/payments/webhook/stripe` | Signed Stripe webhook receiver (uses raw body, recoverable event lease) |

## Customer Auth & Privacy

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create customer (`fullName`, `email`, `password`) |
| `POST` | `/api/auth/login` / `logout` / `logout-all` | Customer session management |
| `POST` | `/api/auth/forgot` / `reset` | Single-use hashed password recovery (revokes all prior sessions on reset) |
| `GET` | `/api/auth/session` | Returns `{ authenticated: boolean, customer? }` |
| `GET` | `/api/account/me` | Customer profile, orders & saved builds |
| `PATCH` / `DELETE` | `/api/account/builds/:id` | Update or remove saved build (strict ownership check) |
| `GET` | `/api/account/export` | GDPR-style JSON export of personal data |
| `DELETE` / `POST` | `/api/account/me` / `/api/account/delete` | Account deletion & anonymization (retains legally required financial rows) |

## Admin Endpoints (`/api/admin/*`)

All admin routes require `sb_admin_session`; mutating endpoints additionally enforce `requireAdminWith2fa` when TOTP is enabled and log to `admin_audit_logs`.

- **Auth & 2FA:** `GET /auth/status`, `POST /auth/claim`, `POST /auth/login`, `GET /auth/session`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/2fa/status`, `POST /auth/2fa/setup`, `POST /auth/2fa/enable`, `POST /auth/2fa/disable`
- **Read-Only Demo:** `GET /api/admin/demo/overview`
- **Operations:** `GET /overview`, `GET /orders`, `GET /orders/export.csv`, `GET /orders/:orderNumber/details`, `PUT /orders/:orderNumber`, `POST /orders/:orderNumber/notes`, `POST /orders/:orderNumber/refund`
- **Inventory & Shipping:** `GET /inventory`, `GET /inventory/low-stock`, `GET /inventory/adjustments`, `POST /inventory/release-expired`, `POST /inventory/:sku/adjust`, `GET / PUT /shipping-rules`
- **Reconciliation & Audit:** `GET /payments/reconcile`, `POST /payments/reconcile/:orderNumber/sync`, `GET /webhooks`, `GET /audit-logs`
- **Catalog, Media & CSV:** `POST / PUT /products`, `PUT /products/:sku/images`, `POST / PUT /builds`, `POST /categories/rename`, `GET / POST /media`, `PUT / DELETE /media/:id`, `GET /catalog/csv/sample`, `GET /catalog/csv/export`, `POST /catalog/csv/preview`, `POST /catalog/csv/import`
- **Branding & Setup:** `POST /themes/activate`, `PUT /appearance/colors`, `PUT /store-profile`, `PUT /currencies`, `PUT /socials`, `PUT /legal/:slug`, `POST / PUT / DELETE /faqs`, `PUT /analytics`, `PUT /referrals/rules`, `GET /setup/presets`, `GET /setup/status`, `POST /setup/apply-vertical`, `POST /setup/purge-demo`, `POST /setup/complete`
