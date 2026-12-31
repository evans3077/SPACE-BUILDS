# Database Schema, Migrations & Backups

## Persistence Adapters

- **`postgres` (production):** Backed by `pg` via `server/adapters/postgresAdapter.ts`. Relational tables hold high-churn entities while store config lives in a JSONB snapshot document (`store_config`).
- **`local-json` (local development):** Atomic temp-file-then-rename persistence to `data/space-builds-db.json`.
- **`memory` (automated tests):** Isolated ephemeral store.

## Ordered Migrations (`server/db/migrations/`)

| Migration | Purpose |
| --- | --- |
| `001_init.sql` | Core `store_config`, `orders`, `customers`, `saved_builds`, `referral_ledger`, `password_reset_tokens`, `processed_webhooks`, and order sequence |
| `002_phase2_concurrency.sql` | Optimistic concurrency `version` columns, pagination indexes, and webhook event statuses |
| `003_phase3_privacy_security.sql` | `sessions`, `admin_audit_logs`, `order_tracking_tokens`, customer anonymization columns |
| `004_phase4_stripe_payments.sql` | Recoverable webhook lease/retry state, refund & dispute tracking fields |
| `005_phase5_inventory_shipping_orders.sql` | `inventory_items`, `stock_reservations`, `inventory_adjustments`, fulfillment status & shipping metadata |
| `006_phase6_whitelabel_media.sql` | `media_assets` binary/metadata table and white-label setup wizard columns |

### Migration & Seed Commands

```bash
# Check migration status
npm run migrate:status

# Apply pending migrations
npm run migrate

# Seed/sync default catalog (preserves existing orders & customers)
npm run seed

# Wipe and re-seed a vertical preset cleanly
npm run seed -- --vertical=camera-rigs --reset
```

Set `RUN_MIGRATIONS_ON_INIT=false` if your CI/CD pipeline runs migrations separately before rolling out application containers.

## Backups & Restoration (PostgreSQL)

### Creating a Compressed Backup

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > "backup-$(date +%Y%m%d-%H%M).dump"
```

### Restoring to a Clean Database

```bash
pg_restore --clean --if-exists --no-owner --no-acl --dbname="$DATABASE_URL" backup-20261231-1200.dump
npm run migrate:status
```

### Local JSON Backup (Dev Only)

```bash
cp data/space-builds-db.json "data/backup-$(date +%Y%m%d).json"
```

> **Tip:** Always test restoration quarterly against a staging database (for example, a Neon branch or temporary Supabase project) before relying on backups.
