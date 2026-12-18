CREATE TABLE IF NOT EXISTS product (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'علبة',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  lot_number TEXT NOT NULL,
  expiry_date DATE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, lot_number)
);

CREATE TABLE IF NOT EXISTS inventory_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  lot_id UUID REFERENCES lot(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  available_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, lot_id)
);

CREATE TABLE IF NOT EXISTS inventory_transaction (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_type TEXT NOT NULL,
  reason_code TEXT,
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  lot_id UUID REFERENCES lot(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,3) NOT NULL,
  actor_name TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  comment TEXT,
  idempotency_key TEXT UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_inventory_transaction_product_time
  ON inventory_transaction(product_id, occurred_at);

CREATE TABLE IF NOT EXISTS receiving_record (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  line_count INTEGER NOT NULL CHECK (line_count >= 0),
  status TEXT NOT NULL CHECK (status IN ('waiting', 'receiving', 'partial', 'complete')),
  expected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receiving_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receiving_id UUID NOT NULL REFERENCES receiving_record(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  lot_id UUID NOT NULL REFERENCES lot(id) ON DELETE RESTRICT,
  quantity_expected NUMERIC(14,3) NOT NULL CHECK (quantity_expected >= 0),
  quantity_received NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'partial', 'complete')),
  UNIQUE (receiving_id, product_id, lot_id)
);

CREATE TABLE IF NOT EXISTS shipment_record (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE,
  destination_name TEXT NOT NULL,
  line_count INTEGER NOT NULL CHECK (line_count >= 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'picking', 'ready', 'shipped', 'received', 'cancelled')),
  ship_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipment_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipment_record(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  lot_id UUID NOT NULL REFERENCES lot(id) ON DELETE RESTRICT,
  quantity_requested NUMERIC(14,3) NOT NULL CHECK (quantity_requested > 0),
  quantity_picked NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity_picked >= 0),
  quantity_cancelled NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity_cancelled >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'partial', 'complete', 'cancelled')),
  UNIQUE (shipment_id, product_id, lot_id)
);

CREATE TABLE IF NOT EXISTS inventory_level (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'supported'
    CHECK (status IN ('supported', 'unsupported')),
  preferred_bin TEXT,
  replenishment_bin TEXT,
  min_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
  reorder_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
  max_quantity NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (max_quantity >= 0),
  expected_lead_time_days INTEGER NOT NULL DEFAULT 0 CHECK (expected_lead_time_days >= 0),
  replenishment_period_days INTEGER NOT NULL DEFAULT 30 CHECK (replenishment_period_days >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id)
);

CREATE TABLE IF NOT EXISTS app_user (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role_name TEXT NOT NULL CHECK (role_name IN ('admin', 'warehouse', 'viewer')),
  facility_scope TEXT NOT NULL DEFAULT 'all',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
