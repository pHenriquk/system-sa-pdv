ALTER TABLE sales
  ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'completed'
    CHECK (status IN ('completed', 'cancelled')),
  ADD COLUMN cancelled_at TIMESTAMPTZ;

ALTER TABLE stock_movements
  DROP CONSTRAINT stock_movements_movement_type_check;

ALTER TABLE stock_movements
  ADD CONSTRAINT stock_movements_movement_type_check
    CHECK (movement_type IN ('opening', 'adjustment', 'sale', 'sale_cancel'));

CREATE TABLE financial_entries (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  sale_id UUID,
  reversal_of_id UUID,
  entry_type VARCHAR(16) NOT NULL CHECK (entry_type IN ('income', 'expense')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  payment_method VARCHAR(16)
    CHECK (payment_method IS NULL OR payment_method IN ('cash', 'pix', 'credit', 'debit')),
  description VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, sale_id, entry_type),
  UNIQUE (reversal_of_id),
  FOREIGN KEY (organization_id, sale_id)
    REFERENCES sales (organization_id, id),
  FOREIGN KEY (organization_id, reversal_of_id)
    REFERENCES financial_entries (organization_id, id),
  CHECK (reversal_of_id IS NULL OR entry_type = 'expense')
);

CREATE INDEX financial_entries_organization_created_idx
  ON financial_entries (organization_id, created_at DESC);

INSERT INTO financial_entries
  (id, organization_id, sale_id, entry_type, amount_cents, payment_method, description, created_at)
SELECT
  md5(s.id::text || ':income')::uuid,
  s.organization_id,
  s.id,
  'income',
  s.total_cents,
  s.payment_method,
  'Receita de venda',
  s.sold_at
FROM sales s;