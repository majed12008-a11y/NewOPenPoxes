CREATE TABLE facility (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
    address TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE location (
    id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facility(id),
    parent_location_id TEXT REFERENCES location(id),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    location_type TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (facility_id, code)
);

CREATE TABLE app_user (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE role (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    permissions TEXT NOT NULL
);

CREATE TABLE role_assignment (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES app_user(id),
    role_id TEXT NOT NULL REFERENCES role(id),
    facility_id TEXT REFERENCES facility(id),
    location_id TEXT REFERENCES location(id),
    UNIQUE (user_id, role_id, facility_id, location_id)
);

CREATE TABLE product (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT,
    unit_of_measure TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE lot (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES product(id),
    lot_number TEXT NOT NULL,
    expiry_date TEXT,
    serial_data TEXT,
    status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (product_id, lot_number)
);

CREATE TABLE inventory_item (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES product(id),
    lot_id TEXT REFERENCES lot(id),
    location_id TEXT NOT NULL REFERENCES location(id),
    quantity NUMERIC NOT NULL CHECK (quantity >= 0),
    reserved_quantity NUMERIC NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    available_quantity NUMERIC NOT NULL CHECK (available_quantity >= 0),
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    UNIQUE (product_id, lot_id, location_id),
    CHECK (reserved_quantity + available_quantity <= quantity)
);

CREATE TABLE inventory_level (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES product(id),
    location_id TEXT NOT NULL REFERENCES location(id),
    status TEXT NOT NULL CHECK (status IN ('supported', 'unsupported')),
    abc_class TEXT,
    comments TEXT,
    preferred_bin_id TEXT REFERENCES location(id),
    replenishment_bin_id TEXT REFERENCES location(id),
    min_quantity NUMERIC NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
    reorder_quantity NUMERIC NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
    max_quantity NUMERIC NOT NULL DEFAULT 0 CHECK (max_quantity >= 0),
    expected_lead_time_days INTEGER CHECK (expected_lead_time_days >= 0),
    replenishment_period_days INTEGER CHECK (replenishment_period_days >= 0),
    forecast_quantity NUMERIC,
    forecast_period_days INTEGER,
    UNIQUE (product_id, location_id),
    CHECK (reorder_quantity <= max_quantity)
);

CREATE TABLE inventory_transaction (
    id TEXT PRIMARY KEY,
    transaction_type TEXT NOT NULL,
    reason_code TEXT,
    source_location_id TEXT REFERENCES location(id),
    destination_location_id TEXT REFERENCES location(id),
    product_id TEXT NOT NULL REFERENCES product(id),
    lot_id TEXT REFERENCES lot(id),
    quantity NUMERIC NOT NULL CHECK (quantity <> 0),
    actor_id TEXT NOT NULL REFERENCES app_user(id),
    occurred_at TEXT NOT NULL,
    comment TEXT,
    idempotency_key TEXT UNIQUE,
    reversal_of_transaction_id TEXT REFERENCES inventory_transaction(id),
    CHECK (source_location_id IS NOT NULL OR destination_location_id IS NOT NULL),
    CHECK (source_location_id IS DISTINCT FROM destination_location_id)
);

CREATE INDEX idx_inventory_transaction_product_time
    ON inventory_transaction(product_id, occurred_at);
CREATE INDEX idx_inventory_transaction_location
    ON inventory_transaction(source_location_id, destination_location_id);
CREATE INDEX idx_inventory_item_location
    ON inventory_item(location_id);
CREATE INDEX idx_lot_product_expiry
    ON lot(product_id, expiry_date);

CREATE TABLE supplier (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'inactive')),
    contact TEXT,
    address TEXT
);

CREATE TABLE requisition (
    id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facility(id),
    supplier_id TEXT REFERENCES supplier(id),
    status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'cancelled', 'complete')),
    requested_by TEXT NOT NULL REFERENCES app_user(id),
    approved_by TEXT REFERENCES app_user(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE requisition_line (
    id TEXT PRIMARY KEY,
    requisition_id TEXT NOT NULL REFERENCES requisition(id),
    product_id TEXT NOT NULL REFERENCES product(id),
    quantity_requested NUMERIC NOT NULL CHECK (quantity_requested > 0),
    quantity_received NUMERIC NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
    status TEXT NOT NULL CHECK (status IN ('pending', 'partial', 'complete', 'cancelled')),
    UNIQUE (requisition_id, product_id)
);

CREATE TABLE shipment (
    id TEXT PRIMARY KEY,
    origin_location_id TEXT NOT NULL REFERENCES location(id),
    destination_facility_id TEXT REFERENCES facility(id),
    destination_description TEXT,
    status TEXT NOT NULL CHECK (status IN ('draft', 'picking', 'packed', 'shipped', 'in_transit', 'received', 'cancelled')),
    shipment_type TEXT,
    tracking_number TEXT,
    expected_ship_at TEXT,
    actual_ship_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE shipment_line (
    id TEXT PRIMARY KEY,
    shipment_id TEXT NOT NULL REFERENCES shipment(id),
    product_id TEXT NOT NULL REFERENCES product(id),
    lot_id TEXT REFERENCES lot(id),
    quantity_requested NUMERIC NOT NULL CHECK (quantity_requested > 0),
    quantity_picked NUMERIC NOT NULL DEFAULT 0 CHECK (quantity_picked >= 0),
    quantity_cancelled NUMERIC NOT NULL DEFAULT 0 CHECK (quantity_cancelled >= 0),
    status TEXT NOT NULL CHECK (status IN ('pending', 'partial', 'complete', 'cancelled'))
);

CREATE TABLE shipment_document (
    id TEXT PRIMARY KEY,
    shipment_id TEXT NOT NULL REFERENCES shipment(id),
    document_type TEXT NOT NULL,
    name TEXT NOT NULL,
    storage_key TEXT,
    external_url TEXT,
    created_at TEXT NOT NULL,
    CHECK (storage_key IS NOT NULL OR external_url IS NOT NULL)
);

CREATE TABLE cycle_count (
    id TEXT PRIMARY KEY,
    location_id TEXT NOT NULL REFERENCES location(id),
    status TEXT NOT NULL CHECK (status IN ('scheduled', 'in_progress', 'complete', 'cancelled')),
    started_at TEXT,
    completed_at TEXT,
    actor_id TEXT REFERENCES app_user(id)
);

CREATE TABLE cycle_count_line (
    id TEXT PRIMARY KEY,
    cycle_count_id TEXT NOT NULL REFERENCES cycle_count(id),
    product_id TEXT NOT NULL REFERENCES product(id),
    lot_id TEXT REFERENCES lot(id),
    expected_quantity NUMERIC NOT NULL,
    counted_quantity NUMERIC NOT NULL CHECK (counted_quantity >= 0),
    variance_quantity NUMERIC NOT NULL,
    comment TEXT
);
