# Environment Variables Reference

Copy `.env.example` to `.env` for local development. **Never commit `.env` or secret keys.**

| Variable | Required in Prod | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `development` | `development`, `test`, or `production` |
| `APP_MODE` | Recommended | inferred | `demo`, `development`, or `production` |
| `PORT` | No | `3000` | HTTP server port |
| `APP_URL` / `SITE_URL` | Yes | `http://localhost:3000` | Canonical public URL for emails, Stripe redirects, SEO canonicals & sitemaps |
| `STORAGE_ADAPTER` | Yes | `local-json` | `postgres` (required in prod), `local-json`, or `memory` |
| `DATABASE_URL` | Yes (when `postgres`) | — | PostgreSQL connection URI |
| `RUN_MIGRATIONS_ON_INIT` | No | `true` | Set `false` if migrations run separately in CI/CD |
| `ALLOW_EPHEMERAL_DEMO_DB` | No | `false` | Opt-in bypass solely for ephemeral demo deployments |
| `SESSION_SECRET` | Yes (32+ chars) | dev random | Cryptographic secret for session & CSRF hardening |
| `ADMIN_PASSCODE` | Recommended | — | Owner admin login passcode |
| `ADMIN_SETUP_TOKEN` | Optional | — | One-time token for browser-based admin claim |
| `PAYMENT_PROVIDER` | Yes | `manual_demo` | Must be `stripe` in `production` |
| `STRIPE_SECRET_KEY` | Yes (when `stripe`) | — | Stripe live/test secret key (`sk_live_...` / `sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | Yes (when `stripe`) | — | Stripe endpoint signing secret (`whsec_...`) |
| `EMAIL_PROVIDER` | Yes | `console` | `console` (dev), `resend`, or `webhook` |
| `RESEND_API_KEY` | When `resend` | — | API key for Resend transactional email delivery |
| `EMAIL_WEBHOOK_URL` | When `webhook` | — | Outbound HTTPS webhook for transactional emails |
| `EMAIL_FROM` | Recommended | store support email | Verified sender address |
| `ALLOWED_ORIGINS` | Recommended | same-origin | Comma-separated CORS allowlist |
| `TRUSTED_HOSTS` | No | `localhost`, `VERCEL_URL` | Additional trusted hostnames for SSR canonical resolution |
| `RESERVATION_TTL_MINUTES` | No | `20` | Minutes before unpaid checkout stock reservations expire |

> Note: Frontend client variables exposed via Vite must start with `VITE_`. Never expose private secrets with a `VITE_` prefix.
