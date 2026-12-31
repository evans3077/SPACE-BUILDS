# Architecture Overview

Space Builds is a full-stack TypeScript monorepo running **React 19 + Vite 8 + Tailwind CSS v4** on the client and **Express 5** on the server (deployable both as a standalone Node.js process via `server.ts` and as a Vercel serverless bundle via `api/index.mjs`).

## Repository Structure

```text
├── api/                          # Serverless entrypoint (built by server/build-vercel.mjs)
├── docs/                         # Buyer-facing documentation (Merchants & Developers)
├── public/assets/products/       # Sample storefront product WebP imagery
├── server/
│   ├── adapters/
│   │   ├── email.ts              # Provider-agnostic email adapter (console/resend/webhook)
│   │   ├── localJsonAdapter.ts   # Atomic JSON persistence for local dev/memory testing
│   │   ├── postgresAdapter.ts    # Production PostgreSQL repository implementation
│   │   ├── postgres/
│   │   │   ├── entitySql.ts      # Order, customer, session, webhook, referral SQL helpers
│   │   │   └── inventorySql.ts   # Transactional stock reservation/consumption SQL helpers
│   │   └── types.ts              # StoreRepository & StoreTransaction interfaces
│   ├── db/
│   │   ├── migrations/           # Ordered SQL migrations (001 through 006)
│   │   └── migrator.ts           # CLI & programmatic migration runner
│   ├── middleware/
│   │   └── authCookies.ts        # Separate admin/customer cookies, CSRF, audit logging
│   ├── payments/
│   │   ├── index.ts              # Payment provider factory (fail-closed in production)
│   │   └── stripeAdapter.ts      # Official Stripe SDK Checkout, refunds & reconciliation
│   ├── routes/
│   │   ├── csvRoutes.ts          # Catalog CSV sample/export/preview/import endpoints
│   │   ├── mediaRoutes.ts        # Media upload, WebP processing & gallery endpoints
│   │   ├── seoRoutes.ts          # sitemap.xml, robots.txt, llms.txt, /.well-known/ard.json
│   │   └── setupRoutes.ts        # 7-step setup wizard & vertical preset endpoints
│   ├── store/
│   │   ├── normalizer.ts         # Schema backward-compatibility normalizer
│   │   ├── queries.ts            # Pure category/theme/currency selectors
│   │   └── seed.ts               # Demo & clean production seed factories
│   ├── app.ts                    # Express app factory & core storefront/order/auth routes
│   ├── csvCatalog.ts             # CSV parser, validator & formula neutralization
│   ├── env.ts                    # Fail-closed environment validation
│   ├── media.ts                  # Sharp-based WebP resizing & magic-byte validation
│   ├── pricing.ts                # Canonical server-side pricing & discount calculator
│   ├── security.ts               # Password hashing, opaque session tokens, redaction
│   ├── seo.ts                    # SSR metadata, JSON-LD, sitemap, robots, HTTP 404 detection
│   ├── shipping.ts               # Configurable shipping zones & surcharge calculation
│   ├── store.ts                  # Repository singleton & re-export facade
│   ├── totp.ts                   # Admin TOTP 2FA & recovery code verification
│   └── verticalPresets.ts        # 6 white-label industry presets
└── src/
    ├── components/
    │   ├── admin/                # 15 modular Admin Dashboard tab components
    │   └── *.tsx                 # Storefront, configurator, cart, portal & modal views
    ├── config/
    │   ├── store.config.ts       # Central white-label configuration pointer
    │   └── verticals/            # Vertical presets (spaceHardware, cameraRigs, solarKits)
    ├── hooks/
    │   ├── useAdminAuthState.ts  # Admin auth & 2FA challenge state
    │   ├── useBrowserNavigation.ts # SPA history routing & popstate sync
    │   ├── useProductComparison.ts # Max-4 comparison tray state
    │   └── useScrollSpy.ts       # Configurator section scroll tracking
    ├── lib/                      # Shared pure pricing, currency, rule engine & API helpers
    └── theme/                    # 6 themes & WCAG AA contrast checking
```

## Security Design Highlights

- **Server-side opaque sessions:** Random 256-bit tokens hashed with SHA-256 in storage; separate `HttpOnly` cookies for customers (`sb_customer_session`) and admins (`sb_admin_session`).
- **CSRF protection:** Double-submit cookie (`sb_csrf`) enforced on cookie-authenticated mutations.
- **Role isolation & audit trail:** Customer sessions can never access admin routes; sensitive admin mutations write redacted entries to an immutable `admin_audit_logs` table.
- **Fail-closed production boot:** `NODE_ENV=production` rejects missing `SESSION_SECRET`, missing PostgreSQL `DATABASE_URL`, or simulated payment providers.
