# Branding, Themes, Legal & Emails

## 6 Built-In Storefront Themes

Switch themes instantly from **Admin → Themes** with live storefront previews:

| Theme Key | Mode | Best Fit |
| --- | --- | --- |
| `orbital-command` | Dark command deck | Workstations, electronics & technical catalogs |
| `studio-minimalist` | Sunlit editorial light | Design studios, minimalist & gallery brands |
| `esports-rig-lab` | High-contrast obsidian | Gaming & performance-oriented gear |
| `modular-blueprint` | Slate grid schematic | DIY kits, engineering & modular systems |
| `warm-creator` | Warm oat studio | Creators, acoustics & boutique specialty gear |
| `mobile-express` | Compact high-density | Mobile-first high-velocity shopping |

## Brand Colors & Accessibility

Custom **primary**, **accent**, and **surface tint** hex values entered in Admin are automatically checked against **WCAG 2.2 AA contrast (`≥ 4.5:1`)** before generating CSS tokens and server-rendered styles.

## Legal Pages & Storefront FAQs

- Edit Privacy Policy, Terms of Service, Return Policy, Shipping Policy, and Warranty terms in **Admin → Legal**.
- Manage homepage/shop FAQs in **Admin → FAQs** — active FAQs automatically render on the storefront and emit valid `FAQPage` Schema.org JSON-LD.

## Transactional Email Templates

All 11 transactional email types (welcome, verification, password reset, order confirmation, payment failed, dispatch, refund, etc.) dynamically pull your store name, logo, support email, and primary brand color. Preview rendered templates inside **Admin → Orders / Emails**.

## Analytics & Privacy Consent

Enter GA4, Google Ads, Meta Pixel, or TikTok Pixel IDs in **Admin → Marketing**. Storefront tracking stays blocked until shoppers explicitly opt in via the consent banner (`sb_analytics_consent`).
