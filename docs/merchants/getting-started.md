# Getting Started & Launch Wizard

This guide walks store owners through launching a live storefront using the built-in **7-Step Setup Wizard** inside `/admin`.

## Accessing the Admin Dashboard

- **Production / Self-Hosted:** Visit `/admin` and sign in with your configured `ADMIN_PASSCODE` (or claim the store once using `ADMIN_SETUP_TOKEN`).
- **Evaluation Preview:** Visit `/admin/demo` to explore settings safely in read-only mode without saving changes.

## Completing the 7-Step Setup Wizard

Open **Admin → Setup** and work through each step:

1. **Business Info** — Enter your store name, support email, country, physical address, default currency (`USD`, `GBP`, or `KES`), timezone, and order-number prefix (e.g., `PH` for `PH-2026-1001`).
2. **Branding** — Upload your logo and favicon, choose a primary/accent/surface-tint color palette (automatically contrast-checked for WCAG AA), select a typography preset, light/dark mode, and one of the 6 built-in themes.
3. **Store Vertical Preset** — Choose a starting vertical (`Computer Hardware`, `Photography`, `Gaming`, `Studio Gear`, `Electronics`, or `Custom`) to update storefront terminology, categories, and compatibility groups automatically.
4. **Catalog** — Choose to start with the demo catalog, import your own catalog via CSV, or launch with an empty catalog.
5. **Stripe Connection** — Verify `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and webhook URL readiness (`POST /api/payments/webhook/stripe`).
6. **Shipping & Business Rules** — Configure shipping zones, free-shipping thresholds, local pickup, return window, discount stacking rule (`stack_both` vs `best_discount_wins`), and referral commissions.
7. **Launch Checklist** — Confirms database connectivity, admin authentication, Stripe readiness, email delivery, branding, legal pages, and removal of demo records before clicking **Complete Setup**.

## Enabling Two-Factor Authentication (Recommended)

In **Admin → Store & Socials** (or Auth security controls), enable TOTP two-factor authentication with an authenticator app and store your single-use recovery codes offline. In `production`, sensitive admin mutations enforce 2FA verification when configured.
