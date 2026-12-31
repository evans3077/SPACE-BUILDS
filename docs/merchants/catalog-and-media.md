# Catalog, CSV Imports & Media Library

## Managing Products

Open **Admin → Catalog & CSV** to:

- Create new products with SKU, name, brand, category, subcategory, swap/compatibility group, USD price, stock quantity, and active status.
- Update pricing, stock levels, active visibility, and related add-on SKUs inline.
- Rename categories storefront-wide while preserving linked product mappings.

## Bulk CSV Import & Export

Space Builds supports CSV operations for four data types:

- **Products** (`products`)
- **Categories** (`categories`)
- **Compatibility Groups** (`compatibility_groups`)
- **Bulk Price/Stock/Active Updates** (`bulk_updates`)

### Safe Import Workflow

1. Click **Download Sample CSV** for the import type you need.
2. Edit in Excel, Google Sheets, or Numbers. Exported CSVs automatically neutralize formula-injection characters (`=`, `+`, `-`, `@`).
3. Upload or paste your CSV and click **Preview & Validate**.
4. Review row-specific validation errors or warnings before confirming **Apply Import**.

## Media Library & Product Galleries

Open **Admin → Media** to upload and manage storefront imagery:

- Accepts PNG, JPEG, WebP, and GIF images up to **5 MB** (SVG and spoofed file headers are blocked for security).
- Uploads are automatically resized (max `1600px` primary, `400px` thumbnail) and converted to **WebP**.
- Edit descriptive **alt text** on every image for accessibility and SEO.
- Assign multiple gallery images per product, reorder them, choose a primary image, or delete unused assets (orphaned references are cleaned up safely).
