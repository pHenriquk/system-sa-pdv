CREATE TABLE financial_categories (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name VARCHAR(80) NOT NULL,
  entry_type VARCHAR(16) NOT NULL CHECK (entry_type IN ('income', 'expense')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, name, entry_type)
);

CREATE INDEX financial_categories_organization_type_idx
  ON financial_categories (organization_id, entry_type, name);

ALTER TABLE financial_entries
  ADD COLUMN IF NOT EXISTS category_id UUID,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

ALTER TABLE financial_entries
  ADD CONSTRAINT financial_entries_category_fk
  FOREIGN KEY (organization_id, category_id)
  REFERENCES financial_categories (organization_id, id);

UPDATE financial_entries
SET paid_at = created_at
WHERE paid_at IS NULL;
