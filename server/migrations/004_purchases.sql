CREATE TABLE suppliers (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(120) NOT NULL,
  cnpj CHAR(14) NOT NULL,
  state_registration VARCHAR(32) NOT NULL DEFAULT '',
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  postal_code VARCHAR(8) NOT NULL DEFAULT '',
  street VARCHAR(120) NOT NULL DEFAULT '',
  address_number VARCHAR(20) NOT NULL DEFAULT '',
  complement VARCHAR(80) NOT NULL DEFAULT '',
  district VARCHAR(80) NOT NULL DEFAULT '',
  city VARCHAR(80) NOT NULL DEFAULT '',
  state CHAR(2) NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id)
);

CREATE UNIQUE INDEX suppliers_organization_cnpj_unique
  ON suppliers (organization_id, cnpj);

CREATE TABLE purchases (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  supplier_id UUID NOT NULL,
  user_id UUID NOT NULL,
  invoice_number VARCHAR(32) NOT NULL,
  series VARCHAR(10) NOT NULL DEFAULT '1',
  access_key CHAR(44),
  issued_at DATE NOT NULL,
  source VARCHAR(8) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'xml')),
  subtotal_cents BIGINT NOT NULL CHECK (subtotal_cents >= 0),
  tax_cents BIGINT NOT NULL CHECK (tax_cents >= 0),
  total_cents BIGINT NOT NULL CHECK (total_cents = subtotal_cents + tax_cents),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, supplier_id, invoice_number, series),
  FOREIGN KEY (organization_id, supplier_id)
    REFERENCES suppliers (organization_id, id),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id)
);

CREATE UNIQUE INDEX purchases_organization_access_key_unique
  ON purchases (organization_id, access_key)
  WHERE access_key IS NOT NULL;
CREATE INDEX purchases_organization_received_idx
  ON purchases (organization_id, received_at DESC);

CREATE TABLE purchase_items (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  purchase_id UUID NOT NULL,
  product_id UUID NOT NULL,
  product_name VARCHAR(120) NOT NULL,
  product_code VARCHAR(64) NOT NULL DEFAULT '',
  barcode VARCHAR(64) NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost_cents BIGINT NOT NULL CHECK (unit_cost_cents >= 0),
  line_total_cents BIGINT NOT NULL CHECK (line_total_cents = unit_cost_cents * quantity),
  tax_cents BIGINT NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (organization_id, purchase_id)
    REFERENCES purchases (organization_id, id),
  FOREIGN KEY (organization_id, product_id)
    REFERENCES products (organization_id, id)
);

CREATE INDEX purchase_items_organization_purchase_idx
  ON purchase_items (organization_id, purchase_id);

ALTER TABLE financial_entries
  ADD COLUMN purchase_id UUID,
  ADD COLUMN supplier_id UUID,
  ADD COLUMN due_date DATE,
  ADD COLUMN payment_status VARCHAR(16) NOT NULL DEFAULT 'paid'
    CHECK (payment_status IN ('pending', 'paid')),
  ADD COLUMN paid_at TIMESTAMPTZ DEFAULT NOW(),
  ADD CONSTRAINT financial_entries_purchase_fk
    FOREIGN KEY (organization_id, purchase_id)
    REFERENCES purchases (organization_id, id),
  ADD CONSTRAINT financial_entries_supplier_fk
    FOREIGN KEY (organization_id, supplier_id)
    REFERENCES suppliers (organization_id, id),
  ADD CONSTRAINT financial_entries_purchase_unique
    UNIQUE (organization_id, purchase_id, entry_type),
  ADD CONSTRAINT financial_entries_sale_purchase_exclusive
    CHECK (sale_id IS NULL OR purchase_id IS NULL);

UPDATE financial_entries
SET paid_at = created_at
WHERE payment_status = 'paid';

ALTER TABLE stock_movements
  ADD COLUMN purchase_id UUID;

ALTER TABLE stock_movements
  DROP CONSTRAINT stock_movements_movement_type_check;

ALTER TABLE stock_movements
  ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN ('opening', 'adjustment', 'sale', 'sale_cancel', 'purchase')),
  ADD CONSTRAINT stock_movements_purchase_fk
    FOREIGN KEY (organization_id, purchase_id)
    REFERENCES purchases (organization_id, id),
  ADD CONSTRAINT stock_movements_sale_purchase_exclusive
    CHECK (sale_id IS NULL OR purchase_id IS NULL);