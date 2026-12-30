ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS xml_content TEXT;

ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS protocol_number VARCHAR(32);
