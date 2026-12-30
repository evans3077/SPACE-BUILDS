import type {
  CompatibilityGroupRecord,
  Product,
  StoreCategoryRecord,
  TopologyZone,
} from '../src/types';
import type { SpaceBuildsDatabase } from './adapters/types';
import { sanitizeSafeMediaUrl } from './media';

export type CsvImportKind =
  | 'products'
  | 'categories'
  | 'compatibility_groups'
  | 'bulk_updates';

export interface CsvRowError {
  rowNumber: number;
  field?: string;
  message: string;
}

export interface CsvPreviewResult {
  kind: CsvImportKind;
  totalRows: number;
  validRows: number;
  errorCount: number;
  errors: CsvRowError[];
  previewRows: Array<Record<string, unknown>>;
  toCreate: number;
  toUpdate: number;
}

const VALID_ZONES = new Set<TopologyZone>(['compute', 'display', 'input', 'studio', 'power']);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Neutralize spreadsheet formula prefixes so exported CSVs are safe when opened
 * in Excel, Google Sheets, or LibreOffice.
 */
export function neutralizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const safe = /^[=+\-@\t]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map((h) => neutralizeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => neutralizeCsvCell(cell)).join(','));
  }
  return `${lines.join('\n')}\n`;
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and CRLF/LF newlines.
 */
export function parseCsv(rawText: string): { headers: string[]; rows: Array<{ rowNumber: number; values: Record<string, string> }> } {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    records.push(row);
  }

  const nonEmpty = records.filter((r) => r.some((cell) => cell !== ''));
  if (nonEmpty.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
  const rows = nonEmpty.slice(1).map((cols, idx) => {
    const values: Record<string, string> = {};
    headers.forEach((header, colIdx) => {
      let val = cols[colIdx] ?? '';
      // Strip formula escape prefix if re-importing a previously exported safe cell
      if (/^'[=+\-@\t]/.test(val)) {
        val = val.slice(1);
      }
      values[header] = val;
    });
    return { rowNumber: idx + 2, values };
  });

  return { headers, rows };
}

function parseBoolCell(raw: string | undefined, fallback: boolean): boolean | null {
  if (raw === undefined || raw === '') return fallback;
  const v = raw.trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'active'].includes(v)) return true;
  if (['false', '0', 'no', 'n', 'inactive'].includes(v)) return false;
  return null;
}

function parsePositiveNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function getSampleCsv(kind: CsvImportKind, storeName = 'Your Store'): string {
  switch (kind) {
    case 'products':
      return serializeCsv(
        [
          'sku',
          'name',
          'brand',
          'category',
          'subcategory',
          'swap_group',
          'price_usd',
          'sale_price_usd',
          'stock_qty',
          'key_specs',
          'compatibility_tags',
          'image_url',
          'is_active',
        ],
        [
          [
            'CAM-BODY-001',
            'Mirrorless Full-Frame Body 45MP',
            'LumenOptic',
            'Camera Bodies',
            'Full-Frame Mirrorless',
            'camera_body',
            2499,
            2299,
            12,
            '45MP sensor; 8K30 video; Dual CFexpress slots',
            'mount:rf;voltage:usb-pd',
            '',
            'true',
          ],
          [
            'CAM-LENS-001',
            '24-70mm f/2.8 Standard Zoom Lens',
            'LumenOptic',
            'Lenses',
            'Zoom Lens',
            'camera_lens',
            1899,
            '',
            9,
            'f/2.8 constant aperture; Weather-sealed; Optical IS',
            'mount:rf;filter:82mm',
            '',
            'true',
          ],
        ]
      );
    case 'categories':
      return serializeCsv(
        ['slug', 'name'],
        [
          ['camera-bodies', 'Camera Bodies'],
          ['lenses', 'Lenses & Optics'],
          ['lighting', 'Studio Lighting'],
          ['tripods-support', `${storeName} Support & Tripods`],
        ]
      );
    case 'compatibility_groups':
      return serializeCsv(
        ['id', 'label', 'zone', 'description'],
        [
          ['camera_body', 'Camera Body', 'compute', 'Primary photo or video body'],
          ['camera_lens', 'Lens', 'display', 'Mount-matched prime or zoom optics'],
          ['field_light', 'Lighting Kit', 'studio', 'Continuous LED or strobe fixtures'],
          ['tripod_support', 'Tripod & Head', 'power', 'Support legs and fluid/ball heads'],
        ]
      );
    case 'bulk_updates':
      return serializeCsv(
        ['sku', 'price_usd', 'sale_price_usd', 'stock_qty', 'is_active'],
        [
          ['CAM-BODY-001', 2399, 2199, 18, 'true'],
          ['CAM-LENS-001', 1849, '', 6, 'true'],
        ]
      );
  }
}

export function exportCatalogCsv(db: SpaceBuildsDatabase, kind: CsvImportKind): string {
  switch (kind) {
    case 'products':
      return serializeCsv(
        [
          'sku',
          'name',
          'brand',
          'category',
          'subcategory',
          'swap_group',
          'price_usd',
          'sale_price_usd',
          'stock_qty',
          'key_specs',
          'compatibility_tags',
          'image_url',
          'is_active',
        ],
        db.products.map((p) => [
          p.sku,
          p.name,
          p.brand,
          p.category,
          p.subcategory,
          p.swapGroup,
          p.priceUsd,
          p.salePriceUsd ?? '',
          p.stockQty,
          (p.keySpecs || []).join('; '),
          (p.compatibilityTags || []).join('; '),
          p.imageUrl || '',
          p.isActive ? 'true' : 'false',
        ])
      );
    case 'categories': {
      const cats = db.storeProfile.categories?.length
        ? db.storeProfile.categories
        : Array.from(
            new Map(db.products.map((p) => [p.categorySlug, { slug: p.categorySlug, name: p.category }])).values()
          );
      return serializeCsv(
        ['slug', 'name'],
        cats.map((c) => [c.slug, c.name])
      );
    }
    case 'compatibility_groups': {
      const groups = db.storeProfile.compatibilityGroups || [];
      return serializeCsv(
        ['id', 'label', 'zone', 'description'],
        groups.map((g) => [g.id, g.label, g.zone, g.description || ''])
      );
    }
    case 'bulk_updates':
      return serializeCsv(
        ['sku', 'price_usd', 'sale_price_usd', 'stock_qty', 'is_active'],
        db.products.map((p) => [
          p.sku,
          p.priceUsd,
          p.salePriceUsd ?? '',
          p.stockQty,
          p.isActive ? 'true' : 'false',
        ])
      );
  }
}

export interface ValidatedCsvImport {
  preview: CsvPreviewResult;
  productsToUpsert?: Product[];
  categoriesToUpsert?: StoreCategoryRecord[];
  groupsToUpsert?: CompatibilityGroupRecord[];
  bulkUpdates?: Array<{
    sku: string;
    priceUsd?: number;
    salePriceUsd?: number | null;
    stockQty?: number;
    isActive?: boolean;
  }>;
}

export function validateCsvImport(
  db: SpaceBuildsDatabase,
  kind: CsvImportKind,
  csvText: string
): ValidatedCsvImport {
  const { headers, rows } = parseCsv(csvText);
  const errors: CsvRowError[] = [];
  const previewRows: Array<Record<string, unknown>> = [];
  let toCreate = 0;
  let toUpdate = 0;

  if (headers.length === 0 || rows.length === 0) {
    return {
      preview: {
        kind,
        totalRows: 0,
        validRows: 0,
        errorCount: 1,
        errors: [{ rowNumber: 1, message: 'CSV is empty or missing data rows.' }],
        previewRows: [],
        toCreate: 0,
        toUpdate: 0,
      },
    };
  }

  if (rows.length > 500) {
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: 0,
        errorCount: 1,
        errors: [{ rowNumber: 1, message: 'CSV exceeds maximum of 500 rows per import.' }],
        previewRows: [],
        toCreate: 0,
        toUpdate: 0,
      },
    };
  }

  const existingBySku = new Map(db.products.map((p) => [p.sku.toUpperCase(), p]));
  const storeName = db.storeProfile.storeName || 'Store';
  const gbpRate = db.currencies.find((c) => c.code === 'GBP')?.exchangeRateFromUsd || 0.79;
  const kesRate = db.currencies.find((c) => c.code === 'KES')?.exchangeRateFromUsd || 129;

  if (kind === 'products') {
    const required = ['sku', 'name', 'category', 'swap_group', 'price_usd'];
    for (const col of required) {
      if (!headers.includes(col)) {
        errors.push({ rowNumber: 1, field: col, message: `Missing required column "${col}".` });
      }
    }
    const productsToUpsert: Product[] = [];
    const seenSkus = new Set<string>();

    if (errors.length === 0) {
      for (const row of rows) {
        const sku = (row.values.sku || '').trim().toUpperCase();
        const name = (row.values.name || '').trim();
        const category = (row.values.category || '').trim();
        const swapGroup = (row.values.swap_group || '').trim();
        const priceUsd = parsePositiveNumber(row.values.price_usd);
        const saleRaw = row.values.sale_price_usd;
        const salePriceUsd = saleRaw ? parsePositiveNumber(saleRaw) : undefined;
        const stockRaw = row.values.stock_qty;
        const stockQty = stockRaw ? parsePositiveNumber(stockRaw) : 10;
        const isActive = parseBoolCell(row.values.is_active, true);

        const rowErrStart: number = errors.length;
        if (!sku || !/^[A-Z0-9_-]{2,40}$/.test(sku)) {
          errors.push({ rowNumber: row.rowNumber, field: 'sku', message: 'SKU must be 2–40 alphanumeric/dash characters.' });
        } else if (seenSkus.has(sku)) {
          errors.push({ rowNumber: row.rowNumber, field: 'sku', message: `Duplicate SKU "${sku}" inside CSV.` });
        }
        if (!name) errors.push({ rowNumber: row.rowNumber, field: 'name', message: 'Product name is required.' });
        if (!category) errors.push({ rowNumber: row.rowNumber, field: 'category', message: 'Category is required.' });
        if (!swapGroup) errors.push({ rowNumber: row.rowNumber, field: 'swap_group', message: 'swap_group is required.' });
        if (priceUsd === null || priceUsd <= 0) {
          errors.push({ rowNumber: row.rowNumber, field: 'price_usd', message: 'price_usd must be a positive number.' });
        }
        if (
          saleRaw &&
          (salePriceUsd === null ||
            salePriceUsd === undefined ||
            (priceUsd !== null && salePriceUsd >= priceUsd))
        ) {
          errors.push({ rowNumber: row.rowNumber, field: 'sale_price_usd', message: 'sale_price_usd must be lower than price_usd.' });
        }
        if (stockQty === null || !Number.isInteger(stockQty)) {
          errors.push({ rowNumber: row.rowNumber, field: 'stock_qty', message: 'stock_qty must be a non-negative integer.' });
        }
        if (isActive === null) {
          errors.push({ rowNumber: row.rowNumber, field: 'is_active', message: 'is_active must be true/false or yes/no.' });
        }

        if (errors.length === rowErrStart && priceUsd !== null && stockQty !== null && isActive !== null) {
          seenSkus.add(sku);
          const existing = existingBySku.get(sku);
          const slug = existing?.slug || `${sku.toLowerCase()}-${slugify(name).slice(0, 48)}`;
          const keySpecs = (row.values.key_specs || '')
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean);
          const compatibilityTags = (row.values.compatibility_tags || '')
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean);
          const safeImg = sanitizeSafeMediaUrl(row.values.image_url);
          const brand = (row.values.brand || existing?.brand || name.split(' ')[0] || storeName).trim();
          const subcategory = (row.values.subcategory || existing?.subcategory || category).trim();

          const prod: Product = {
            ...(existing || {}),
            id: existing?.id || sku,
            sku,
            slug,
            name,
            brand,
            category,
            categorySlug: slugify(category),
            subcategory,
            swapGroup,
            builds: existing?.builds || [],
            isDefaultBuildItem: existing?.isDefaultBuildItem ?? false,
            priceUsd: Math.round(priceUsd * 100) / 100,
            priceGbp: Math.round(priceUsd * gbpRate * 100) / 100,
            priceKes: Math.round(priceUsd * kesRate),
            salePriceUsd: typeof salePriceUsd === 'number' ? Math.round(salePriceUsd * 100) / 100 : undefined,
            saleBadgeText:
              typeof salePriceUsd === 'number'
                ? `Save $${Math.round(priceUsd - salePriceUsd)}`
                : undefined,
            stockQty,
            relatedAddOnSkus: existing?.relatedAddOnSkus || [],
            keySpecs: keySpecs.length > 0 ? keySpecs : existing?.keySpecs || [],
            compatibilityTags: compatibilityTags.length > 0 ? compatibilityTags : existing?.compatibilityTags,
            imageUrl: safeImg ?? existing?.imageUrl,
            images: existing?.images,
            isActive,
            seo: existing?.seo || {
              title: `${name} | ${storeName}`,
              description: `${name} — ${keySpecs.slice(0, 3).join(', ') || category}.`,
              keywords: `${name}, ${category}, ${brand}`,
              canonicalPath: `/products/${slug}`,
            },
            geoSummary: existing?.geoSummary || `${name} in ${category} (${subcategory}).`,
            aeoFaqs: existing?.aeoFaqs || [],
          };

          productsToUpsert.push(prod);
          if (existing) toUpdate += 1;
          else toCreate += 1;

          previewRows.push({
            rowNumber: row.rowNumber,
            action: existing ? 'update' : 'create',
            sku,
            name,
            category,
            priceUsd: prod.priceUsd,
            stockQty: prod.stockQty,
            isActive: prod.isActive,
          });
        }
      }
    }

    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: productsToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate,
      },
      productsToUpsert,
    };
  }

  if (kind === 'categories') {
    const existingCats = new Set((db.storeProfile.categories || []).map((c) => c.slug));
    const categoriesToUpsert: StoreCategoryRecord[] = [];
    for (const row of rows) {
      const name = (row.values.name || '').trim();
      const slug = slugify(row.values.slug || name);
      if (!name) {
        errors.push({ rowNumber: row.rowNumber, field: 'name', message: 'Category name is required.' });
        continue;
      }
      if (!slug) {
        errors.push({ rowNumber: row.rowNumber, field: 'slug', message: 'Category slug is invalid.' });
        continue;
      }
      categoriesToUpsert.push({ slug, name });
      if (existingCats.has(slug)) toUpdate += 1;
      else toCreate += 1;
      previewRows.push({ rowNumber: row.rowNumber, action: existingCats.has(slug) ? 'update' : 'create', slug, name });
    }
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: categoriesToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate,
      },
      categoriesToUpsert,
    };
  }

  if (kind === 'compatibility_groups') {
    const existingGroups = new Set((db.storeProfile.compatibilityGroups || []).map((g) => g.id));
    const groupsToUpsert: CompatibilityGroupRecord[] = [];
    for (const row of rows) {
      const id = (row.values.id || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      const label = (row.values.label || '').trim();
      const zone = (row.values.zone || 'compute').trim().toLowerCase() as TopologyZone;
      const description = (row.values.description || '').trim() || undefined;
      if (!id) {
        errors.push({ rowNumber: row.rowNumber, field: 'id', message: 'Compatibility group id is required.' });
        continue;
      }
      if (!label) {
        errors.push({ rowNumber: row.rowNumber, field: 'label', message: 'Compatibility group label is required.' });
        continue;
      }
      if (!VALID_ZONES.has(zone)) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'zone',
          message: `zone must be one of: ${Array.from(VALID_ZONES).join(', ')}.`,
        });
        continue;
      }
      groupsToUpsert.push({ id, label, zone, description });
      if (existingGroups.has(id)) toUpdate += 1;
      else toCreate += 1;
      previewRows.push({ rowNumber: row.rowNumber, action: existingGroups.has(id) ? 'update' : 'create', id, label, zone });
    }
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: groupsToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate,
      },
      groupsToUpsert,
    };
  }

  // bulk_updates
  const bulkUpdates: NonNullable<ValidatedCsvImport['bulkUpdates']> = [];
  for (const row of rows) {
    const sku = (row.values.sku || '').trim().toUpperCase();
    const existing = existingBySku.get(sku);
    if (!sku || !existing) {
      errors.push({ rowNumber: row.rowNumber, field: 'sku', message: `SKU "${sku || '(blank)'}" not found in catalog.` });
      continue;
    }

    const update: NonNullable<ValidatedCsvImport['bulkUpdates']>[number] = { sku: existing.sku };
    const rowErrStart = errors.length;

    if (row.values.price_usd !== undefined && row.values.price_usd !== '') {
      const priceUsd = parsePositiveNumber(row.values.price_usd);
      if (priceUsd === null || priceUsd <= 0) {
        errors.push({ rowNumber: row.rowNumber, field: 'price_usd', message: 'price_usd must be a positive number.' });
      } else {
        update.priceUsd = Math.round(priceUsd * 100) / 100;
      }
    }

    if (row.values.sale_price_usd !== undefined) {
      if (row.values.sale_price_usd === '') {
        update.salePriceUsd = null;
      } else {
        const sale = parsePositiveNumber(row.values.sale_price_usd);
        const refPrice = update.priceUsd ?? existing.priceUsd;
        if (sale === null || sale >= refPrice) {
          errors.push({ rowNumber: row.rowNumber, field: 'sale_price_usd', message: 'sale_price_usd must be lower than price_usd.' });
        } else {
          update.salePriceUsd = Math.round(sale * 100) / 100;
        }
      }
    }

    if (row.values.stock_qty !== undefined && row.values.stock_qty !== '') {
      const stock = parsePositiveNumber(row.values.stock_qty);
      if (stock === null || !Number.isInteger(stock)) {
        errors.push({ rowNumber: row.rowNumber, field: 'stock_qty', message: 'stock_qty must be a non-negative integer.' });
      } else {
        update.stockQty = stock;
      }
    }

    if (row.values.is_active !== undefined && row.values.is_active !== '') {
      const active = parseBoolCell(row.values.is_active, existing.isActive);
      if (active === null) {
        errors.push({ rowNumber: row.rowNumber, field: 'is_active', message: 'is_active must be true/false or yes/no.' });
      } else {
        update.isActive = active;
      }
    }

    if (errors.length === rowErrStart) {
      bulkUpdates.push(update);
      toUpdate += 1;
      previewRows.push({
        rowNumber: row.rowNumber,
        action: 'update',
        sku: existing.sku,
        priceUsd: update.priceUsd ?? existing.priceUsd,
        stockQty: update.stockQty ?? existing.stockQty,
        isActive: update.isActive ?? existing.isActive,
      });
    }
  }

  return {
    preview: {
      kind,
      totalRows: rows.length,
      validRows: bulkUpdates.length,
      errorCount: errors.length,
      errors,
      previewRows: previewRows.slice(0, 50),
      toCreate: 0,
      toUpdate,
    },
    bulkUpdates,
  };
}
