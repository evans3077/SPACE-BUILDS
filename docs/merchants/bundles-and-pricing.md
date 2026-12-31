# Modular Bundles, Pricing & Promotions

## How Modular Bundles Work

Bundles (called *Builds*, *Rigs*, *Kits*, or *Systems* depending on your chosen vertical) group compatible products into required or optional slots:

- **Category-Locked Swaps:** Customers can only swap items within the matching `swapGroup`, preventing incompatible combinations.
- **Min/Max Slot Quantities:** Set minimum and maximum selectable quantities per slot.
- **Rule Engine:** Define conditional requirements (`require_slot_if_selected`), mutual exclusions (`exclude_slot_if_selected`, `exclude_sku_pair`), tag matches, and group quantity caps.

Manage bundles from **Admin → Builds & Rules**.

## Tiered Completion Discounts

Each bundle supports percentage discounts based on how much of the kit a shopper completes (for example: `50%+` = 3% off, `60%+` = 5% off, `80%+` = 7% off, `100%` = 10% off). Tiers can be adjusted or toggled per bundle.

## Promo Codes & Stacking Rules

Create percentage promo codes in **Admin → Promos & Refs** with minimum spend thresholds and expiration dates.

Control how promo codes combine with bundle tier discounts in **Admin → Store & Socials**:

- **`stack_both`** — Customers receive both the bundle tier discount and a valid promo code.
- **`best_discount_wins`** — Only the single highest discount applies automatically.

## Referral Program

Configure referral commission rules and payout status (`Pending` → `Approved` → `Paid` / `Voided`). Pending referral commissions are automatically voided if an order is cancelled or fully refunded.

## Multi-Currency Pricing

Manage active currencies (`USD`, `GBP`, `KES`, and exchange rates) in **Admin → Store & Socials**. All charges are validated server-side against the canonical catalog prices before Stripe checkout begins.
