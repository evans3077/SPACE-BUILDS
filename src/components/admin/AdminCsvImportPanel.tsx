import React from 'react';
import { Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';

type CsvKind = 'products' | 'categories' | 'compatibility_groups' | 'bulk_updates';

interface CsvPreviewResponse {
  kind: CsvKind;
  totalRows: number;
  validRows: number;
  errorCount: number;
  errors: Array<{ rowNumber: number; field?: string; message: string }>;
  previewRows: Array<Record<string, unknown>>;
  toCreate: number;
  toUpdate: number;
}

interface AdminCsvImportPanelProps {
  isDemoMode: boolean;
  onReloadOverview: () => Promise<void>;
  onRefreshStorefront: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminCsvImportPanel: React.FC<AdminCsvImportPanelProps> = ({
  isDemoMode,
  onReloadOverview,
  onRefreshStorefront,
  onNotify,
  onError,
}) => {
  const [kind, setKind] = React.useState<CsvKind>('products');
  const [csvText, setCsvText] = React.useState('');
  const [preview, setPreview] = React.useState<CsvPreviewResponse | null>(null);
  const [busy, setBusy] = React.useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setPreview(null);
    };
    reader.readAsText(file);
  };

  const handlePreview = async () => {
    if (!csvText.trim()) {
      onError('Upload a CSV file or paste CSV content first.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<CsvPreviewResponse>('/api/admin/catalog/csv/preview', {
        method: 'POST',
        body: { kind, csvText },
      });
      setPreview(res);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (isDemoMode) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ imported: boolean; summary: CsvPreviewResponse }>(
        '/api/admin/catalog/csv/import',
        {
          method: 'POST',
          body: { kind, csvText },
        }
      );
      setPreview(res.summary);
      setCsvText('');
      await onReloadOverview();
      await onRefreshStorefront();
      onNotify(
        `CSV imported: ${res.summary.toCreate} created, ${res.summary.toUpdate} updated.`
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <FileSpreadsheet className="h-4 w-4 text-[var(--brand-primary-ink)]" />
            Catalog CSV Import &amp; Export
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Bulk manage products, categories, compatibility groups, or price/stock updates with row-level validation before applying.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/admin/catalog/csv/sample?kind=${kind}`}
            download
            className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <Download className="h-3.5 w-3.5" /> Sample CSV
          </a>
          <a
            href={`/api/admin/catalog/csv/export?kind=${kind}`}
            download
            className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as CsvKind);
            setPreview(null);
          }}
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <option value="products">Products</option>
          <option value="categories">Categories</option>
          <option value="compatibility_groups">Compatibility Groups</option>
          <option value="bulk_updates">Bulk Price / Stock / Active Updates</option>
        </select>

        <label
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <Upload className="h-3.5 w-3.5" /> Load .csv File
          <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="sr-only" />
        </label>
      </div>

      <textarea
        rows={5}
        value={csvText}
        onChange={(e) => {
          setCsvText(e.target.value);
          setPreview(null);
        }}
        placeholder="Paste CSV content here or load a .csv file above..."
        className="font-mono-num mt-3 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs"
        style={{ borderRadius: 'var(--radius-button)' }}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || isDemoMode}
          onClick={handlePreview}
          className="inline-flex h-9 items-center gap-1.5 border border-[var(--brand-primary)] px-4 text-xs font-semibold text-[var(--brand-primary-ink)] disabled:opacity-50"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Preview &amp; Validate
        </button>
        <button
          type="button"
          disabled={isDemoMode || busy || !preview || preview.errorCount > 0 || preview.validRows === 0}
          onClick={handleImport}
          className="inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-45"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--on-primary)',
            borderRadius: 'var(--radius-button)',
          }}
        >
          Apply Import
        </button>
      </div>

      {preview && (
        <div
          className="mt-4 space-y-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4 text-xs"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <div className="flex flex-wrap gap-4 font-semibold">
            <span>Rows: {preview.totalRows}</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              Valid: {preview.validRows} ({preview.toCreate} new, {preview.toUpdate} update)
            </span>
            <span className={preview.errorCount > 0 ? 'text-red-700 dark:text-red-400' : 'text-[var(--text-secondary)]'}>
              Errors: {preview.errorCount}
            </span>
          </div>

          {preview.errors.length > 0 && (
            <div className="space-y-1 border border-red-500/30 bg-red-500/10 p-3 text-red-800 dark:text-red-200">
              {preview.errors.slice(0, 15).map((err, i) => (
                <div key={i}>
                  Row {err.rowNumber}
                  {err.field ? ` (${err.field})` : ''}: {err.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
