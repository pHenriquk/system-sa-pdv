ALTER TABLE organizations
  ADD COLUMN timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

ALTER TABLE users
  ADD CONSTRAINT users_organization_id_id_unique UNIQUE (organization_id, id);

CREATE TABLE products (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(120) NOT NULL,
  barcode VARCHAR(64),
  category VARCHAR(80) NOT NULL DEFAULT '',
  cost_cents BIGINT NOT NULL CHECK (cost_cents >= 0),
  price_cents BIGINT NOT NULL CHECK (price_cents >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id)
);

CREATE UNIQUE INDEX products_organization_barcode_unique
  ON products (organization_id, barcode)
  WHERE barcode IS NOT NULL;
CREATE INDEX products_organization_name_idx
  ON products (organization_id, name);

CREATE TABLE sales (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NOT NULL,
  sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subtotal_cents BIGINT NOT NULL CHECK (subtotal_cents > 0),
  discount_cents BIGINT NOT NULL CHECK (discount_cents >= 0),
  total_cents BIGINT NOT NULL CHECK (total_cents = subtotal_cents - discount_cents),
  payment_method VARCHAR(16) NOT NULL
    CHECK (payment_method IN ('cash', 'pix', 'credit', 'debit')),
  amount_received_cents BIGINT NOT NULL CHECK (amount_received_cents >= total_cents),
  change_cents BIGINT NOT NULL CHECK (change_cents = amount_received_cents - total_cents),
  profit_cents BIGINT NOT NULL,
  UNIQUE (organization_id, id),
  CHECK (discount_cents < subtotal_cents),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id)
);

CREATE INDEX sales_organization_sold_at_idx
  ON sales (organization_id, sold_at DESC);

CREATE TABLE sale_items (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  sale_id UUID NOT NULL,
  product_id UUID NOT NULL,
  product_name VARCHAR(120) NOT NULL,
  product_barcode VARCHAR(64),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents BIGINT NOT NULL CHECK (unit_price_cents >= 0),
  unit_cost_cents BIGINT NOT NULL CHECK (unit_cost_cents >= 0),
  line_total_cents BIGINT NOT NULL
    CHECK (line_total_cents = unit_price_cents * quantity),
  UNIQUE (organization_id, sale_id, product_id),
  FOREIGN KEY (organization_id, sale_id)
    REFERENCES sales (organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, product_id)
    REFERENCES products (organization_id, id)
);

CREATE INDEX sale_items_organization_sale_idx
  ON sale_items (organization_id, sale_id);
CREATE INDEX sale_items_organization_product_idx
  ON sale_items (organization_id, product_id);

CREATE TABLE stock_movements (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  product_id UUID NOT NULL,
  user_id UUID NOT NULL,
  sale_id UUID,
  movement_type VARCHAR(16) NOT NULL
    CHECK (movement_type IN ('opening', 'adjustment', 'sale')),
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (organization_id, product_id)
    REFERENCES products (organization_id, id),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id),
  FOREIGN KEY (organization_id, sale_id)
    REFERENCES sales (organization_id, id)
);

CREATE INDEX stock_movements_organization_product_created_idx
  ON stock_movements (organization_id, product_id, created_at DESC);
