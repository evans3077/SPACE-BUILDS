# Space Builds Documentation

Welcome to the official **Space Builds v1.0** documentation — a commercial white-label e-commerce storefront and modular bundle configurator.

Choose the guide tailored to your role:

---

## For Merchants & Store Operators

Practical, non-technical guides for running your store day to day from the Admin Dashboard (`/admin`):

1. **[Getting Started & Launch Wizard](./merchants/getting-started.md)** — Complete the 7-step setup wizard, choose a store vertical, remove demo records, and go live.
2. **[Catalog, CSV Imports & Media Library](./merchants/catalog-and-media.md)** — Add/edit products, run bulk CSV imports/exports, upload WebP-optimized product galleries, and manage alt text.
3. **[Modular Bundles, Pricing & Promotions](./merchants/bundles-and-pricing.md)** — Configure bundle slots, compatibility rules, tiered completion discounts, promo codes, referrals, and multi-currency pricing.
4. **[Orders, Inventory, Shipping & Refunds](./merchants/orders-and-inventory.md)** — Manage fulfillment stages, stock reservations, low-stock alerts, shipping zones, Stripe refunds, disputes, and payment reconciliation.
5. **[Branding, Themes, Legal & Emails](./merchants/branding-and-themes.md)** — Switch between 6 built-in themes, customize brand colors/typography, edit legal pages and FAQs, and preview transactional emails.

---

## For Developers & Agencies

Technical reference for architecture, customization, deployment, operations, and commercial packaging:

1. **[Architecture Overview](./developers/architecture.md)** — Modular backend/frontend layout, adapter seams, session security, and client hooks.
2. **[Database Schema, Migrations & Backups](./developers/database-and-migrations.md)** — PostgreSQL tables, migrations `001`–`006`, seeding CLI, automated backup & restoration commands.
3. **[REST API Reference](./developers/api-reference.md)** — Public storefront, catalog, configurator, checkout, webhook, customer/privacy, and admin endpoints.
4. **[Environment Variables Reference](./developers/environment-variables.md)** — Required and optional `.env` variables across `demo`, `development`, and `production`.
5. **[Theming & Compatibility Rule Engine](./developers/theming-and-rules.md)** — Creating custom themes with WCAG AA checks and extending configurator slot rules.
6. **[Deployment, Docker & Upgrades](./developers/deployment-and-upgrades.md)** — Step-by-step guides for Vercel, Neon/Supabase PostgreSQL, standard Node.js, optional Docker, and safe version upgrades.
7. **[Commercial Release Packaging & Asset Audit](./developers/release-packaging.md)** — Buyer-facing archive exclusions, `.gitattributes`, and third-party license/asset ownership review.
