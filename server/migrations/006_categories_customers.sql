CREATE TABLE categories (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(80) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, name)
);

CREATE INDEX categories_organization_name_idx
  ON categories (organization_id, name);

ALTER TABLE products
  ADD COLUMN category_id UUID;

ALTER TABLE products
  ADD CONSTRAINT products_category_fk
  FOREIGN KEY (organization_id, category_id)
  REFERENCES categories (organization_id, id);

CREATE TABLE customers (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(120) NOT NULL,
  document VARCHAR(18) NOT NULL DEFAULT '',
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

CREATE INDEX customers_organization_name_idx
  ON customers (organization_id, name);
