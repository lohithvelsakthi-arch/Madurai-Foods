-- SQLite migration for Order-to-Audit ERP
-- Monetary values are stored as integer PAISA (1 INR = 100 paisa)
-- Quantities stored as NUMERIC(14,4)

-- Roles (static lookup)
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  description TEXT
);

INSERT OR IGNORE INTO roles (name, description) VALUES
    ('SALESMAN', 'Field sales representative for customer orders'),
    ('FACTORY_ADMIN', 'Manages orders, GST invoicing, dispatch, and payments'),
    ('PRODUCTION_SUPERVISOR', 'Manages raw materials, BOMs, production runs, and wastage'),
    ('ACCOUNTANT_AUDITOR', 'Read-only access to financial, GST, stock, and audit reports'),
    ('OWNER', 'Executive overview of revenue, stock, production, and margins');

-- Users
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id),
    phone TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Customers
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    customer_type TEXT NOT NULL DEFAULT 'RETAILER',
    gstin TEXT,
    state TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    email TEXT,
    assigned_salesman_id INTEGER REFERENCES users(id),
    credit_limit_paisa INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    gstin TEXT,
    state TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    email TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Products
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Snacks',
    hsn_code TEXT NOT NULL,
    gst_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    description TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Product Variants
CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    pack_size NUMERIC(12,4) NOT NULL,
    pack_unit TEXT NOT NULL DEFAULT 'g',
    stock_unit TEXT NOT NULL DEFAULT 'packets',
    selling_price_paisa INTEGER NOT NULL,
    opening_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    current_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    reorder_level NUMERIC(14,4) NOT NULL DEFAULT 20,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Raw Materials
CREATE TABLE IF NOT EXISTS raw_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    opening_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    current_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    weighted_avg_rate_paisa INTEGER NOT NULL DEFAULT 0,
    reorder_level NUMERIC(14,4) NOT NULL DEFAULT 10,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Packaging Materials
CREATE TABLE IF NOT EXISTS packaging_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    opening_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    current_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    weighted_avg_rate_paisa INTEGER NOT NULL DEFAULT 0,
    reorder_level NUMERIC(14,4) NOT NULL DEFAULT 50,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- BOMs
CREATE TABLE IF NOT EXISTS boms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    version INTEGER NOT NULL DEFAULT 1,
    expected_output_qty NUMERIC(14,4) NOT NULL,
    output_unit TEXT NOT NULL DEFAULT 'packets',
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bom_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
    material_type TEXT NOT NULL CHECK (material_type IN ('RAW_MATERIAL','PACKAGING')),
    raw_material_id INTEGER,
    packaging_material_id INTEGER,
    quantity NUMERIC(14,4) NOT NULL,
    unit TEXT NOT NULL,
    packaging_role TEXT DEFAULT 'PRIMARY',
    FOREIGN KEY (raw_material_id) REFERENCES raw_materials(id),
    FOREIGN KEY (packaging_material_id) REFERENCES packaging_materials(id)
);

-- Purchases
CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_number TEXT UNIQUE NOT NULL,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
    purchase_date DATE NOT NULL DEFAULT (DATE('now')),
    invoice_ref TEXT,
    total_amount_paisa INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    material_type TEXT NOT NULL CHECK (material_type IN ('RAW_MATERIAL','PACKAGING')),
    raw_material_id INTEGER,
    packaging_material_id INTEGER,
    quantity NUMERIC(14,4) NOT NULL,
    unit TEXT NOT NULL,
    rate_paisa INTEGER NOT NULL,
    line_total_paisa INTEGER NOT NULL,
    batch_number TEXT,
    expiry_date DATE,
    FOREIGN KEY (raw_material_id) REFERENCES raw_materials(id),
    FOREIGN KEY (packaging_material_id) REFERENCES packaging_materials(id)
);

-- Production Runs
CREATE TABLE IF NOT EXISTS production_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_number TEXT UNIQUE NOT NULL,
    product_variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    bom_id INTEGER NOT NULL REFERENCES boms(id),
    batch_number TEXT,
    run_date DATE NOT NULL DEFAULT (DATE('now')),
    status TEXT NOT NULL DEFAULT 'COMPLETED',
    expected_output_qty NUMERIC(14,4) NOT NULL,
    actual_good_qty NUMERIC(14,4) NOT NULL,
    damaged_packaging_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
    wastage_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
    yield_variance_percent NUMERIC(8,2) NOT NULL DEFAULT 0,
    raw_material_cost_paisa INTEGER NOT NULL DEFAULT 0,
    packaging_cost_paisa INTEGER NOT NULL DEFAULT 0,
    labour_cost_paisa INTEGER NOT NULL DEFAULT 0,
    overhead_cost_paisa INTEGER NOT NULL DEFAULT 0,
    total_cost_paisa INTEGER NOT NULL DEFAULT 0,
    cost_per_packet_paisa INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS production_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    production_run_id INTEGER NOT NULL REFERENCES production_runs(id) ON DELETE CASCADE,
    material_type TEXT NOT NULL CHECK (material_type IN ('RAW_MATERIAL','PACKAGING')),
    raw_material_id INTEGER,
    packaging_material_id INTEGER,
    planned_qty NUMERIC(14,4) NOT NULL,
    actual_qty NUMERIC(14,4) NOT NULL,
    damaged_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
    unit TEXT NOT NULL,
    rate_paisa INTEGER NOT NULL,
    total_cost_paisa INTEGER NOT NULL,
    variance_percent NUMERIC(8,2) NOT NULL DEFAULT 0,
    FOREIGN KEY (raw_material_id) REFERENCES raw_materials(id),
    FOREIGN KEY (packaging_material_id) REFERENCES packaging_materials(id)
);

-- Sales Orders
CREATE TABLE IF NOT EXISTS sales_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT UNIQUE NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    salesman_id INTEGER NOT NULL REFERENCES users(id),
    order_date DATE NOT NULL DEFAULT (DATE('now')),
    status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','APPROVED','REJECTED','INVOICED','DISPATCHED')),
    subtotal_paisa INTEGER NOT NULL DEFAULT 0,
    tax_total_paisa INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sales_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id),
    product_variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    quantity NUMERIC(14,4) NOT NULL,
    unit_price_paisa INTEGER NOT NULL,
    total_price_paisa INTEGER NOT NULL
);

-- Invoices
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id),
    invoice_number TEXT UNIQUE NOT NULL,
    invoice_date DATE NOT NULL DEFAULT (DATE('now')),
    taxable_value_paisa INTEGER NOT NULL,
    cgst_paisa INTEGER,
    sgst_paisa INTEGER,
    igst_paisa INTEGER,
    total_amount_paisa INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Payments
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id),
    amount_paisa INTEGER NOT NULL,
    payment_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Movements
CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_type TEXT NOT NULL CHECK (material_type IN ('RAW_MATERIAL','PACKAGING','FINISHED')),
    material_id INTEGER NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('OPENING','PURCHASE','PRODUCTION_ISSUE','PRODUCTION_RECEIPT','DISPATCH','ADJUSTMENT')),
    quantity NUMERIC(14,4) NOT NULL,
    unit TEXT NOT NULL,
    reference_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Finished Goods
CREATE TABLE IF NOT EXISTS finished_goods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_variant_id INTEGER NOT NULL REFERENCES product_variants(id),
    opening_stock NUMERIC(14,4) NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Expenses
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    production_run_id INTEGER REFERENCES production_runs(id),
    description TEXT NOT NULL,
    amount_paisa INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Alerts
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id),
    action TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_mat ON inventory_movements(material_type, material_id);