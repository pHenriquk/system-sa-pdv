ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS seller_id UUID;

ALTER TABLE sales
  ADD CONSTRAINT sales_seller_fk
  FOREIGN KEY (organization_id, seller_id)
  REFERENCES users (organization_id, id);

UPDATE sales s
SET seller_id = u.id
FROM users u
WHERE s.organization_id = u.organization_id
  AND u.role = 'Administrador'
  AND s.seller_id IS NULL;

CREATE INDEX IF NOT EXISTS sales_organization_seller_sold_idx
  ON sales (organization_id, seller_id, sold_at DESC);
