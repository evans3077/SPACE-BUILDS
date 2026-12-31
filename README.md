# Space Builds — Modular Custom Kit & Hardware Storefront Template

**Space Builds** is a commercial white-label e-commerce storefront and modular bundle configurator built with **React 19, TypeScript, Tailwind CSS v4, Vite 8, and Express 5**. It supports custom multi-slot bundle kits with strict compatibility-group swap locks, tiered completion discounts, multi-currency formatting (`USD`, `GBP`, `KES`), 6 switchable WCAG AA–checked visual themes, server-side SEO/JSON-LD injection, a customer portal with password reset and saved/shared builds, Stripe Checkout + webhook verification, and a modular Admin Dashboard.

> **Documentation Index:** See **[`docs/README.md`](./docs/README.md)** for full guides tailored to **[Merchants](./docs/merchants/getting-started.md)** and **[Developers & Agencies](./docs/developers/architecture.md)** (deployment, Docker, backups, API reference, theming, and release packaging).

---

## 1. Quick Start (Local Development)

Requires **Node.js `>=20.19.0 <25`** and **npm `>=10.0.0`** (standardized on `npm` + `package-lock.json` as the single package-manager source of truth).

```bash
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

- **Storefront:** `/` (Hero Carousel, Companion Bundles, Catalog)
- **Catalog:** `/shop` and `/categories/:slug`
- **Build Configurator:** `/builds/:slug` (e.g. `/builds/ai-workforce`)
- **Product Detail:** `/products/:slug`
- **Community Builds:** `/community`
- **Order Tracking:** `/track`
- **Customer Portal:** `/account`, `/auth/login`, `/auth/register`, `/auth/reset`
- **Admin Dashboard:** `/admin`
- **Read-Only Admin Demo Preview:** `/admin/demo` or `/admin?demo=1`

---

## 2. White-Label Rebranding (`src/config/store.config.ts`)

All storefront branding, navigation, terminology, category definitions, compatibility swap groups, trust promises, feature toggles, default currency, and default theme live in a typed configuration module:

- **Main config:** `src/config/store.config.ts`
- **Included vertical presets:**
  - `src/config/verticals/spaceHardware.ts` — Custom PCs, workstations & electronics (default)
  - `src/config/verticals/cameraRigs.ts` — Cinema cameras, lenses & field production rigs (`OpticFrame Rigs`)
  - `src/config/verticals/solarKits.ts` — Hybrid inverters, LiFePO4 batteries & PV arrays (`HelioGrid Systems`)

To switch verticals or customize store copy without editing UI components:

1. Open `src/config/store.config.ts` and point `export const storeConfig: StoreConfig = ...` to your chosen vertical or custom config object.
2. Optionally seed the matching database snapshot:

```bash
npm run seed -- --vertical=camera-rigs --reset
```

---

## 3. Six Differentiated Storefront Themes & Strict WCAG AA Contrast

Theme definitions live in `src/theme/tokens/` and `src/theme/contrast.ts`:

| Theme Key | Mode | Layout Variant | Best Fit |
| --- | --- | --- | --- |
| `orbital-command` | Dark canvas & hero | `command-deck` | Technical workstation & engineering hardware |
| `studio-minimalist` | Sunlit light canvas & hero | `editorial-gallery` | Design monitors, pen displays, minimalism |
| `esports-rig-lab` | High-contrast obsidian | `performance-lab` | Gaming PCs & esports gear |
| `modular-blueprint` | Slate CAD grid canvas | `blueprint-grid` | Modular DIY specs & engineering kits |
| `warm-creator` | Oat/parchment studio | `creator-workspace` | Content creators & acoustic setups |
| `mobile-express` | High-density compact | `express-mobile` | Fast mobile catalog browsing |

Every custom primary, accent, and surface-tint hex entered in Admin **Themes & Brand Colors** is automatically contrast-checked (`>= 4.5:1` WCAG AA) before applying CSS variables and generating SSR styles.

---

## 4. Storage Adapters & Seeding CLI

Configured via `STORAGE_ADAPTER` and `DATABASE_URL` in `.env`:

- **`local-json`** *(default in dev)*: Atomic temporary-file-then-rename persistence to `data/space-builds-db.json`.
- **`postgres`** *(required in `NODE_ENV=production` unless `ALLOW_EPHEMERAL_DEMO_DB=true`)*: Uses PostgreSQL via `pg` (`server/adapters/postgresAdapter.ts`) and runs `server/db/migrations/001_init.sql` automatically at startup.
- **`memory`**: In-memory store for isolated unit tests.

### Database Seeding CLI

```bash
# Seed/sync default Space Hardware store (preserves existing orders & customers)
npm run seed

# Wipe and re-seed a specific vertical cleanly
npm run seed -- --vertical=solar-kits --reset
```

---

## 5. Authentication, Admin Access & Email Recovery

- **Fail-closed production config (`server/env.ts`)**: `NODE_ENV=production` refuses to boot without `SESSION_SECRET` (32+ chars) and PostgreSQL (`DATABASE_URL`, unless `ALLOW_EPHEMERAL_DEMO_DB=true`).
- **HMAC-Signed Session Tokens (`server/security.ts`)**: Sessions survive server restarts and multi-instance deployments when `SESSION_SECRET` is set.
- **Admin Claim & Login:**
  - Recommended for production: set `ADMIN_PASSCODE` in environment variables.
  - Optional browser claim: set `ADMIN_SETUP_TOKEN` (minimum 8-char password + setup token required once). Unauthenticated browser claiming is blocked in production when neither variable is configured.
  - Read-only evaluation: enable/visit `/admin/demo` (`GET /api/admin/demo/overview`). All write endpoints reject unauthenticated or demo requests with `401`.
- **Password Reset (`POST /api/auth/forgot` & `POST /api/auth/reset`)**:
  - Generates a crypto-random token, stores only its SHA-256 hash with a 15-minute expiry, enforces single-use invalidation, and **never returns reset tokens in HTTP responses**.
  - Delivery adapters in `server/adapters/email.ts`: `console` (dev logs), `resend` (`RESEND_API_KEY`), or `webhook` (`EMAIL_WEBHOOK_URL`).

---

## 6. Payments & Webhooks (`server/payments/`)

Controlled by `PAYMENT_PROVIDER`:

- **`manual_demo`** *(default for quick start)*: Records orders with transparent `manual_demo` payment status (never claims a fake credit card charge succeeded).
- **`stripe`** *(production Checkout Sessions)*:
  - Set `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`.
  - Checkout creates an order in `pending_payment`, generates a real Stripe Checkout Session URL, and awaits signed webhooks at `POST /api/payments/webhook/stripe`.
  - Webhook handler verifies `Stripe-Signature` HMAC timestamps (`t=...,v1=...`) against raw request bytes and enforces idempotency via `processedWebhooks`.

---

## 7. Analytics & Privacy Consent

Tracking tags (GA4, Google Ads, Meta Pixel, TikTok Pixel) configured in Admin **Marketing** or bootstrap settings are rendered by `src/components/ClientSeoAndAnalytics.tsx`:

- ID formats are validated strictly before tag creation.
- When tracking IDs are configured, shoppers receive an accessible consent notice (`sb_analytics_consent`) and external tracking scripts stay blocked until explicit opt-in.
- Rapid duplicate client events are deduplicated with a short TTL window.

---

## 8. Building, Testing & Deploying

```bash
# Type-check strict TypeScript (also aliased to npm run lint)
npm run typecheck

# Run pure unit tests (pricing, filters, themes, status, personas, FAQs, rules)
npm run test:unit

# Run API, DB, Stripe, session, security & optional real-Postgres integration tests
npm run test:integration

# Run the entire test suite (unit + integration)
npm test

# Build frontend + Vercel serverless bundle (api/index.mjs + api/ssr-template.html)
npm run build

# Start Node server in production
npm start
```

### Vercel Deployment

`vercel.json` routes API endpoints, `sitemap.xml`, `robots.txt`, and public storefront HTML pages (`/`, `/shop`, `/builds/*`, `/products/*`, `/categories/*`, `/community`, `/policies/*`, `/track`) through `api/index.mjs` (`server/vercel-entry.ts`) so SSR meta tags, canonical links, OpenGraph tags, theme tokens, and JSON-LD schemas render reliably before React hydrates, while static JS/CSS/product assets are served directly from `dist/`.

Set `APP_URL`, `SESSION_SECRET`, `ADMIN_PASSCODE`, `DATABASE_URL`, and optionally Stripe/Resend variables in your Vercel project environment settings.

---

## 9. Bundled Visual Assets

All product images under `public/assets/products/` and studio/hero photography under `src/assets/images/` are bundled locally inside the repository with zero runtime third-party hotlink dependencies. Replace these files or set custom `imageUrl` paths in Admin Catalog when launching a client store.
