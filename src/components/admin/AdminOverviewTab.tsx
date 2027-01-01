import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Boxes,
  Calendar,
  Download,
  Package,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildOverviewMetricsCsv,
  OVERVIEW_DATE_RANGE_OPTIONS,
  type AdminDashboardMetrics,
  type OverviewDateRange,
} from '../../lib/adminAnalytics';
import type { AdminTab } from './types';

export interface AdminOverviewTabProps {
  metrics: AdminDashboardMetrics;
  storeName: string;
  dateRange: OverviewDateRange;
  onDateRangeChange: (next: OverviewDateRange) => void;
  onOpenTab: (tab: AdminTab, options?: { productSearch?: string }) => void;
}

function formatCompactMoney(amount: number, currencyCode: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
      maximumFractionDigits: safe >= 1000 ? 0 : 2,
    }).format(safe);
  } catch {
    return `${currencyCode} ${safe.toLocaleString()}`;
  }
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  metrics,
  storeName,
  dateRange,
  onDateRangeChange,
  onOpenTab,
}) => {
  const [barMetric, setBarMetric] = React.useState<'orders' | 'revenue'>('orders');
  const [gaugeMode, setGaugeMode] = React.useState<'stock' | 'fulfillment'>('stock');
  const [areaTab, setAreaTab] = React.useState<'overview' | 'revenue' | 'orders'>('overview');
  const [hoveredMonth, setHoveredMonth] = React.useState<number | null>(null);
  const [hoveredAreaIdx, setHoveredAreaIdx] = React.useState<number | null>(null);

  const activeRangeLabel =
    OVERVIEW_DATE_RANGE_OPTIONS.find((opt) => opt.id === dateRange)?.label || 'This Year';

  const handleExportOverviewCsv = () => {
    const csv = buildOverviewMetricsCsv(metrics, activeRangeLabel);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-overview-${dateRange}-${metrics.year}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const gaugePercent =
    gaugeMode === 'stock' ? metrics.inStockHealthPercent : metrics.fulfillmentCompletionPercent;
  const clampedGauge = Math.max(0, Math.min(100, gaugePercent));

  // Semi-circle SVG arc math (radius 92)
  const arcRadius = 92;
  const arcLength = Math.PI * arcRadius;
  const arcDashOffset = arcLength * (1 - clampedGauge / 100);

  // Monthly bar chart scale
  const barValues = metrics.monthlySeries.map((pt) =>
    barMetric === 'orders' ? pt.orderCount : pt.revenue
  );
  const rawMaxBar = Math.max(barMetric === 'orders' ? 4 : 1, ...barValues);
  const maxBarValue = barMetric === 'orders' ? Math.ceil(rawMaxBar) : rawMaxBar;
  const barTicks = [1, 0.75, 0.5, 0.25, 0].map((frac) => {
    const v = maxBarValue * frac;
    if (barMetric === 'orders') return String(Math.round(v));
    if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return String(Math.round(v));
  });

  // Area chart geometry (680 x 210 viewBox)
  const chartW = 760;
  const chartH = 210;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const seriesA = metrics.monthlySeries.map((pt) =>
    areaTab === 'orders' ? pt.orderCount : pt.revenue
  );
  const seriesB = metrics.monthlySeries.map((pt) =>
    areaTab === 'orders' ? pt.paidCount : pt.paidRevenue
  );
  const showDualSeries = areaTab === 'overview' || areaTab === 'orders';
  const maxAreaValue = Math.max(1, ...seriesA, ...(showDualSeries ? seriesB : [0]));

  const toX = (idx: number) => padL + (idx / 11) * plotW;
  const toY = (val: number, maxV: number) => padT + plotH - (val / maxV) * plotH;

  const lineAPath = seriesA
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v, maxAreaValue).toFixed(1)}`)
    .join(' ');
  const areaAPath = `${lineAPath} L ${toX(11).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const lineBPath = seriesB
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v, maxAreaValue).toFixed(1)}`)
    .join(' ');
  const areaBPath = `${lineBPath} L ${toX(11).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const primarySeriesLabel = areaTab === 'orders' ? 'Total Orders' : 'Recorded Revenue';
  const secondarySeriesLabel = areaTab === 'orders' ? 'Settled Orders' : 'Settled Revenue';

  const statusPillClass = (tone: 'success' | 'warning' | 'danger' | 'info') => {
    if (tone === 'success') return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    if (tone === 'danger') return 'bg-rose-500/12 text-rose-700 dark:text-rose-300';
    if (tone === 'info') return 'bg-sky-500/12 text-sky-700 dark:text-sky-300';
    return 'bg-amber-500/12 text-amber-700 dark:text-amber-300';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
            Dashboard
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Live orders, revenue, and catalog health for {storeName} · {activeRangeLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1">
            <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
            <label htmlFor="overview-date-range" className="sr-only">
              Filter dashboard date range
            </label>
            <select
              id="overview-date-range"
              value={dateRange}
              onChange={(e) => onDateRangeChange(e.target.value as OverviewDateRange)}
              className="h-7 bg-transparent pr-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
            >
              {OVERVIEW_DATE_RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportOverviewCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Row 1: Left (2 KPI cards + Monthly Bar Chart) | Right (Semi-Circle Gauge Card) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-6 xl:col-span-7">
          {/* 2-up KPI Cards */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onOpenTab('catalog')}
              className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-left transition-colors hover:border-[var(--brand-primary)]/50"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[var(--text-primary)]">
                <Boxes className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <p className="mt-4 text-sm font-medium text-[var(--text-secondary)]">
                Active Catalog SKUs
              </p>
              <div className="mt-2 flex items-end justify-between gap-2">
                <span className="font-display tabular-nums text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {metrics.activeProducts.toLocaleString()}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    metrics.outOfStockProducts > 0 || metrics.lowStockProducts > 0
                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {metrics.outOfStockProducts > 0
                    ? `${metrics.outOfStockProducts} out`
                    : metrics.lowStockProducts > 0
                      ? `${metrics.lowStockProducts} low`
                      : `${metrics.activeBuilds} builds`}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenTab('orders')}
              className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-left transition-colors hover:border-[var(--brand-primary)]/50"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[var(--text-primary)]">
                <Box className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <p className="mt-4 text-sm font-medium text-[var(--text-secondary)]">
                Orders
              </p>
              <div className="mt-2 flex items-end justify-between gap-2">
                <span className="font-display tabular-nums text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {metrics.totalOrders.toLocaleString()}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    metrics.cancelledOrders > 0
                      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {metrics.cancelledOrders > 0 ? (
                    <>
                      <ArrowDown className="h-3 w-3" />
                      {metrics.cancelledOrders} cancelled
                    </>
                  ) : (
                    <>
                      <ArrowUp className="h-3 w-3" />
                      {metrics.paidOrDemoOrders} active
                    </>
                  )}
                </span>
              </div>
            </button>
          </div>

          {/* Monthly Sales / Orders Bar Chart */}
          <section
            aria-label="Monthly orders and revenue chart"
            className="flex-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Monthly {barMetric === 'orders' ? 'Orders' : 'Sales'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Live recorded {barMetric === 'orders' ? 'order volume' : 'gross revenue'} for {metrics.year}
                </p>
              </div>
              <div
                role="group"
                aria-label="Monthly bar chart metric"
                className="inline-flex rounded-xl bg-[var(--bg-surface-muted)] p-1 text-xs font-semibold"
              >
                <button
                  type="button"
                  aria-pressed={barMetric === 'orders'}
                  onClick={() => setBarMetric('orders')}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    barMetric === 'orders'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Orders
                </button>
                <button
                  type="button"
                  aria-pressed={barMetric === 'revenue'}
                  onClick={() => setBarMetric('revenue')}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    barMetric === 'revenue'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Revenue
                </button>
              </div>
            </div>

            <div className="relative mt-6 flex h-[196px] gap-2.5">
              {/* Y-axis numeric labels */}
              <div className="tabular-nums flex h-full w-8 shrink-0 flex-col justify-between pb-7 pt-1 text-right text-[10.5px] font-medium text-[var(--text-secondary)]">
                {barTicks.map((lbl, idx) => (
                  <span key={`${lbl}-${idx}`} className="leading-none">
                    {lbl}
                  </span>
                ))}
              </div>

              <div className="relative min-w-0 flex-1">
                {/* Subtle horizontal guide lines */}
                <div className="pointer-events-none absolute inset-x-0 bottom-7 top-1 flex flex-col justify-between">
                  {barTicks.map((_, row) => (
                    <div key={row} className="w-full border-t border-[var(--border-hairline)]/80" />
                  ))}
                </div>

                {/* Vertical rounded bars */}
                <div className="relative flex h-full items-end justify-between gap-1 pb-7 pt-1 sm:gap-2">
                  {metrics.monthlySeries.map((pt) => {
                    const val = barMetric === 'orders' ? pt.orderCount : pt.revenue;
                    const pct = val > 0 ? Math.max(8, (val / maxBarValue) * 100) : 2.5;
                    const isHovered = hoveredMonth === pt.monthIndex;
                    return (
                      <div
                        key={pt.label}
                        onMouseEnter={() => setHoveredMonth(pt.monthIndex)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className="relative flex h-full flex-1 flex-col items-center justify-end"
                      >
                        {isHovered && (
                          <div className="pointer-events-none absolute -top-3 z-10 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-md">
                            {pt.label}:{' '}
                            {barMetric === 'orders'
                              ? `${pt.orderCount} order${pt.orderCount === 1 ? '' : 's'}`
                              : formatCompactMoney(pt.revenue, metrics.baseCurrencyCode)}
                          </div>
                        )}
                        <div
                          className="w-full max-w-[18px] rounded-t-md transition-all duration-200"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: val > 0 ? 'var(--brand-primary)' : 'var(--border-hairline)',
                            opacity: val > 0 ? (isHovered ? 1 : 0.9) : 0.45,
                          }}
                        />
                        <span className="absolute -bottom-6 text-[9.5px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                          {pt.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Semi-Circle Gauge Card (Stock Health / Fulfillment Completion) */}
        <section
          aria-label="Store health gauge"
          className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] xl:col-span-5"
        >
          <div className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {gaugeMode === 'stock' ? 'Inventory Health' : 'Order Completion'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {gaugeMode === 'stock'
                    ? 'Active SKUs currently in stock across catalog'
                    : 'Non-cancelled orders confirmed or fulfilled'}
                </p>
              </div>
              <div
                role="group"
                aria-label="Gauge mode"
                className="inline-flex shrink-0 rounded-lg bg-[var(--bg-surface-muted)] p-0.5 text-[11px] font-semibold"
              >
                <button
                  type="button"
                  aria-pressed={gaugeMode === 'stock'}
                  onClick={() => setGaugeMode('stock')}
                  className={`rounded-md px-2 py-1 ${
                    gaugeMode === 'stock'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Stock
                </button>
                <button
                  type="button"
                  aria-pressed={gaugeMode === 'fulfillment'}
                  onClick={() => setGaugeMode('fulfillment')}
                  className={`rounded-md px-2 py-1 ${
                    gaugeMode === 'fulfillment'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Orders
                </button>
              </div>
            </div>

            <div className="relative mx-auto mt-6 flex max-w-[270px] flex-col items-center">
              <svg viewBox="0 0 220 126" className="w-full overflow-visible" aria-hidden="true">
                <path
                  d={`M ${110 - arcRadius} 112 A ${arcRadius} ${arcRadius} 0 0 1 ${110 + arcRadius} 112`}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d={`M ${110 - arcRadius} 112 A ${arcRadius} ${arcRadius} 0 0 1 ${110 + arcRadius} 112`}
                  fill="none"
                  stroke="var(--brand-primary)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={arcLength}
                  strokeDashoffset={arcDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="-mt-12 text-center">
                <p className="font-display tabular-nums text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                  {clampedGauge.toFixed(1)}%
                </p>
                <span className="mt-2 inline-flex rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {gaugeMode === 'stock'
                    ? `${metrics.activeProducts - metrics.outOfStockProducts} of ${metrics.activeProducts} SKUs available`
                    : `${metrics.paidOrDemoOrders} settled / recorded`}
                </span>
              </div>
            </div>

            <p className="mx-auto mt-5 max-w-xs text-center text-sm text-[var(--text-secondary)]">
              {metrics.grossRevenue > 0
                ? `Total recorded revenue is ${formatCompactMoney(metrics.grossRevenue, metrics.baseCurrencyCode)} across ${metrics.totalOrders} order${metrics.totalOrders === 1 ? '' : 's'}.`
                : 'No live revenue recorded yet. Orders appear here automatically after checkout.'}
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-4 py-5 text-center">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Revenue</p>
              <p className="font-display tabular-nums mt-1 text-base font-bold text-[var(--text-primary)]">
                {formatCompactMoney(metrics.grossRevenue, metrics.baseCurrencyCode)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Low Stock</p>
              <p className="font-display tabular-nums mt-1 text-base font-bold text-[var(--text-primary)]">
                {metrics.lowStockProducts}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Avg Order</p>
              <p className="font-display tabular-nums mt-1 text-base font-bold text-[var(--text-primary)]">
                {formatCompactMoney(metrics.averageOrderValue, metrics.baseCurrencyCode)}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Full-width Dual-Series Statistics Area Chart */}
      <section
        aria-label="Store statistics area chart"
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Statistics
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Monthly order and revenue trends derived strictly from recorded store orders
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Statistics series"
              className="inline-flex rounded-xl bg-[var(--bg-surface-muted)] p-1 text-xs font-semibold"
            >
              {(['overview', 'revenue', 'orders'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={areaTab === tab}
                  onClick={() => setAreaTab(tab)}
                  className={`rounded-lg px-3 py-1.5 capitalize transition-colors ${
                    areaTab === tab
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              {activeRangeLabel} ({metrics.year})
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--brand-primary)' }} aria-hidden="true" />
              {primarySeriesLabel}
            </span>
            {showDualSeries && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full opacity-75" style={{ backgroundColor: 'var(--brand-accent)' }} aria-hidden="true" />
                {secondarySeriesLabel}
              </span>
            )}
          </div>
          {hoveredAreaIdx !== null && metrics.monthlySeries[hoveredAreaIdx] && (
            <div className="font-mono-num rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)]">
              {metrics.monthlySeries[hoveredAreaIdx].label} {metrics.year}:{' '}
              {areaTab === 'orders'
                ? `${seriesA[hoveredAreaIdx]} total · ${seriesB[hoveredAreaIdx]} settled`
                : showDualSeries
                  ? `${formatCompactMoney(seriesA[hoveredAreaIdx], metrics.baseCurrencyCode)} recorded · ${formatCompactMoney(seriesB[hoveredAreaIdx], metrics.baseCurrencyCode)} settled`
                  : formatCompactMoney(seriesA[hoveredAreaIdx], metrics.baseCurrencyCode)}
            </div>
          )}
        </div>

        <div className="mt-3 w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="h-[230px] w-full min-w-[540px]"
            role="img"
            aria-label={`Monthly ${areaTab} area chart for ${metrics.year}`}
            onMouseLeave={() => setHoveredAreaIdx(null)}
          >
            <defs>
              <linearGradient id="sbAdminAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.26" />
                <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="sbAdminAreaGradB" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand-accent)" stopOpacity="0.18" />
                <stop offset="100%" stopColor="var(--brand-accent)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Gridlines & Y labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const labelVal = Math.round(maxAreaValue * frac);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    x2={chartW - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--border-hairline)"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-secondary)"
                  >
                    {areaTab === 'orders' ? labelVal : labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
                  </text>
                </g>
              );
            })}

            {/* Area + lines */}
            <path d={areaAPath} fill="url(#sbAdminAreaGrad)" />
            <path
              d={lineAPath}
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {showDualSeries && (
              <>
                <path d={areaBPath} fill="url(#sbAdminAreaGradB)" />
                <path
                  d={lineBPath}
                  fill="none"
                  stroke="var(--brand-accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.8"
                />
              </>
            )}

            {/* Interactive vertical crosshair & hover bands */}
            {hoveredAreaIdx !== null && (
              <line
                x1={toX(hoveredAreaIdx)}
                x2={toX(hoveredAreaIdx)}
                y1={padT}
                y2={padT + plotH}
                stroke="var(--brand-primary)"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.55"
              />
            )}

            {/* Data points & X labels */}
            {metrics.monthlySeries.map((pt, idx) => {
              const x = toX(idx);
              const yA = toY(seriesA[idx], maxAreaValue);
              const yB = toY(seriesB[idx], maxAreaValue);
              const isHov = hoveredAreaIdx === idx;
              const hitW = plotW / 11;
              return (
                <g key={pt.label}>
                  {(seriesA[idx] > 0 || isHov) && (
                    <circle
                      cx={x}
                      cy={yA}
                      r={isHov ? '5' : '3.5'}
                      fill="var(--brand-primary)"
                      stroke="var(--bg-surface)"
                      strokeWidth="1.5"
                    />
                  )}
                  {showDualSeries && isHov && (
                    <circle
                      cx={x}
                      cy={yB}
                      r="4"
                      fill="var(--brand-accent)"
                      stroke="var(--bg-surface)"
                      strokeWidth="1.5"
                    />
                  )}
                  <text
                    x={x}
                    y={chartH - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isHov ? '700' : '400'}
                    fill={isHov ? 'var(--text-primary)' : 'var(--text-secondary)'}
                  >
                    {pt.label}
                  </text>
                  <rect
                    x={x - hitW / 2}
                    y={padT}
                    width={hitW}
                    height={plotH + padB}
                    fill="transparent"
                    onMouseEnter={() => setHoveredAreaIdx(idx)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Row 3: Left (Catalog Mix by Category) | Right (Recent Orders Table) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Catalog Breakdown Card */}
        <section
          aria-label="Catalog breakdown by category"
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 xl:col-span-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Catalog Breakdown
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                SKU distribution across active store categories
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('catalog')}
              className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            >
              Manage
            </button>
          </div>

          {metrics.categoryBreakdown.length === 0 ? (
            <p className="mt-6 text-sm text-[var(--text-secondary)]">
              No products in catalog yet. Import a CSV or add SKUs in Catalog &amp; CSV.
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {metrics.categoryBreakdown.map((row) => (
                <li key={row.category}>
                  <button
                    type="button"
                    onClick={() => onOpenTab('catalog', { productSearch: row.category })}
                    className="w-full text-left group"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary-ink)]">
                        {row.category}
                      </span>
                      <span className="tabular-nums shrink-0 font-semibold text-[var(--text-primary)]">
                        {row.sharePercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>{row.count} SKU{row.count === 1 ? '' : 's'}</span>
                      {row.lowStockCount > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {row.lowStockCount} low stock
                        </span>
                      )}
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, row.sharePercent)}%`,
                          backgroundColor: 'var(--brand-primary)',
                        }}
                      />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Orders Table Card */}
        <section
          aria-label="Recent orders"
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Recent Orders
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTab('orders')}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filter</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('orders')}
                className="inline-flex h-9 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              >
                See all
              </button>
            </div>
          </div>

          {metrics.recentOrders.length === 0 ? (
            <p className="mt-6 text-sm text-[var(--text-secondary)]">
              No orders recorded yet. New checkouts appear here in real time.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[46%]" />
                  <col className="w-[18%]" />
                  <col className="w-[14%]" />
                  <col className="w-[22%]" />
                </colgroup>
                <thead>
                  <tr className="border-y border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
                    <th className="py-3 pr-3">Order &amp; Item</th>
                    <th className="px-2.5 py-3">Customer</th>
                    <th className="px-2.5 py-3">Total</th>
                    <th className="py-3 pl-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {metrics.recentOrders.map((row) => (
                    <tr
                      key={row.orderNumber}
                      className="transition-colors hover:bg-[var(--bg-surface-muted)]/50"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
                            <Package className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              title={row.primaryItemLabel}
                              className="truncate text-xs font-bold text-[var(--text-primary)]"
                            >
                              {row.primaryItemLabel}
                            </p>
                            <p className="font-mono-num truncate text-[11px] text-[var(--text-secondary)]">
                              {row.orderNumber} · {row.itemCount} item{row.itemCount === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="truncate px-2.5 py-3.5 text-xs text-[var(--text-secondary)]">
                        {row.customerName}
                      </td>
                      <td className="tabular-nums px-2.5 py-3.5 text-xs font-semibold text-[var(--text-primary)]">
                        {formatCompactMoney(row.totalDisplay, row.currencyCode)}
                      </td>
                      <td className="py-3.5 pl-2.5 text-right">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusPillClass(
                            row.statusTone
                          )}`}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
