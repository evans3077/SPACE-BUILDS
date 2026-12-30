-- Phase 5: Transactional Inventory Reservations, Adjustment History & Fulfillment Lifecycle

CREATE TABLE IF NOT EXISTS sb_inventory_items (
  sku TEXT PRIMARY KEY,
  on_hand_qty INTEGER NOT NULL CHECK (on_hand_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_stock_reservations (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_order_status
  ON sb_stock_reservations (order_number, status);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_status_expires
  ON sb_stock_reservations (status, expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_sku_status
  ON sb_stock_reservations (sku, status);

CREATE TABLE IF NOT EXISTS sb_inventory_adjustments (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  delta_qty INTEGER NOT NULL,
  reserved_delta INTEGER NOT NULL DEFAULT 0,
  previous_on_hand INTEGER NOT NULL,
  new_on_hand INTEGER NOT NULL,
  reason TEXT NOT NULL,
  order_number TEXT,
  actor TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_sku_created
  ON sb_inventory_adjustments (sku, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_created
  ON sb_inventory_adjustments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_orders_fulfillment_status_created
  ON sb_orders ((COALESCE(payload->>'fulfillmentStatus', status)), created_at DESC);
