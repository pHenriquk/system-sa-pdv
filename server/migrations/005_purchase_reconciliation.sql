ALTER TABLE purchases
  ADD COLUMN discount_cents BIGINT NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  ADD COLUMN other_charges_cents BIGINT NOT NULL DEFAULT 0 CHECK (other_charges_cents >= 0),
  DROP CONSTRAINT purchases_check,
  ADD CONSTRAINT purchases_total_reconciliation_check
    CHECK (total_cents = subtotal_cents - discount_cents + tax_cents + other_charges_cents);

ALTER TABLE purchase_items
  DROP CONSTRAINT purchase_items_check,
  ADD CONSTRAINT purchase_items_line_total_nonnegative_check
    CHECK (line_total_cents >= 0);