# Deployment, Docker & Safe Upgrades

## Option 1: Vercel + Neon / Supabase PostgreSQL (Recommended)

1. **Provision PostgreSQL:** Create a database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the pooled connection string (`DATABASE_URL`).
2. **Import repository to Vercel:**
   - Build command: `npm run build` (runs `vite build && node server/build-vercel.mjs` producing `dist/` + `api/index.mjs`).
   - Framework preset: Other (configured via `vercel.json`).
3. **Configure Environment Variables** in Vercel Project Settings (see [Environment Variables Reference](./environment-variables.md)):
   - `NODE_ENV=production`, `APP_MODE=production`, `STORAGE_ADAPTER=postgres`, `DATABASE_URL=...`, `SESSION_SECRET=...`, `ADMIN_PASSCODE=...`, `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY=...`, `STRIPE_WEBHOOK_SECRET=...`, `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=...`, `APP_URL=https://yourdomain.com`.
4. **Configure Stripe Webhook:** Point Stripe Dashboard → Webhooks to `https://yourdomain.com/api/payments/webhook/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`, and `charge.dispute.created`.
5. **Verify:** Visit `/api/health` and complete `/admin` → **Setup**.

## Option 2: Standard Node.js Server (VPS / Railway / Render / Fly.io)

Requires **Node.js `>=20.19.0 <25`**.

```bash
npm ci
npm run build
npm run migrate
npm run start
```

Put a TLS reverse proxy (Caddy, Nginx, or platform load balancer) in front of port `3000` forwarding `X-Forwarded-Proto` and `X-Forwarded-For`.

## Option 3: Optional Docker Deployment

Save this example `Dockerfile` in your deployment fork:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/api ./api
COPY --from=build /app/server ./server
COPY --from=build /app/tsconfig.json ./tsconfig.json
EXPOSE 3000
CMD ["npm", "run", "start"]
```

Pair with a managed PostgreSQL database or a `postgres:16-alpine` service in `docker-compose.yml` mounting a persistent volume for `/var/lib/postgresql/data`.

## Upgrading Safely

1. Take a PostgreSQL backup (`pg_dump --format=custom "$DATABASE_URL" > pre-upgrade.dump`).
2. Pull the new release and review `CHANGELOG`/migration notes.
3. Run `npm ci && npm run typecheck && npm run build`.
4. Run `npm run migrate:status` and `npm run migrate` against staging first, then production.
5. Smoke-test `/api/health`, `/sitemap.xml`, a product page, configurator checkout, and `/admin`.
