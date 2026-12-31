# Orders, Inventory, Shipping & Refunds

## Separate Payment & Fulfillment Lifecycles

Space Builds tracks **payment status** independently from **fulfillment status** so you never lose clarity on delayed payments, partial refunds, or disputes:

- **Fulfillment flow:** `Pending Payment` → `Payment Confirmed` → `Processing` → `Ready for Dispatch` → `Shipped` → `Delivered`
- **Exception states:** `Cancelled`, `Payment Failed`, `Partially Refunded`, `Refunded`, `Returned`, `Disputed`

Open **Admin → Orders** to search/filter orders, add internal team notes, export orders to CSV, inspect the activity timeline, and print formatted invoices.

## Dispatching Orders

When marking an order **Shipped**, enter the **carrier name** and **tracking number**. The customer automatically receives a branded dispatch notification email with their tracking link.

## Transactional Inventory & Low-Stock Alerts

- Stock is checked and **reserved inside a database transaction** during checkout across standalone items and bundle components combined — preventing overselling of the last unit.
- Expired unpaid reservations release automatically (or trigger manually via **Release Expired**).
- Confirmed Stripe payments permanently deduct stock; cancellations and eligible refunds restore stock automatically.
- Review **Low-Stock Warnings** and the immutable **Inventory Adjustment History** in Admin.

## Shipping Rules

Configure shipping zones, allowed/restricted countries, flat-rate shipping, free-shipping thresholds, local pickup, product-specific surcharges, and estimated delivery windows in **Admin → Store & Socials**.

## Refunds, Disputes & Reconciliation

- Issue **full or partial Stripe refunds** directly from **Admin → Orders** (protected by idempotency keys and logged to the immutable admin audit trail).
- Stripe chargeback/dispute webhooks automatically flag affected orders as `Disputed`.
- Use **Payment Reconciliation** to compare local order payment statuses against Stripe and sync discrepancies safely.
