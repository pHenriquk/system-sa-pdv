ALTER TABLE products
  ADD COLUMN IF NOT EXISTS ncm VARCHAR(8);

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS approximate_tax_cents BIGINT NOT NULL DEFAULT 0
    CHECK (approximate_tax_cents >= 0),
  ADD COLUMN IF NOT EXISTS approximate_tax_rate_bps INTEGER NOT NULL DEFAULT 0
    CHECK (approximate_tax_rate_bps >= 0);

ALTER TABLE sale_items
  ADD COLUMN IF NOT EXISTS ncm VARCHAR(8),
  ADD COLUMN IF NOT EXISTS approximate_tax_cents BIGINT NOT NULL DEFAULT 0
    CHECK (approximate_tax_cents >= 0),
  ADD COLUMN IF NOT EXISTS approximate_tax_rate_bps INTEGER NOT NULL DEFAULT 0
    CHECK (approximate_tax_rate_bps >= 0);

CREATE TABLE IF NOT EXISTS ibpt_rates (
  id UUID PRIMARY KEY,
  ncm VARCHAR(8) NOT NULL,
  aliquota_federal_bps INTEGER NOT NULL CHECK (aliquota_federal_bps >= 0),
  aliquota_estadual_bps INTEGER NOT NULL CHECK (aliquota_estadual_bps >= 0),
  aliquota_municipal_bps INTEGER NOT NULL CHECK (aliquota_municipal_bps >= 0),
  aliquota_cbs_bps INTEGER NOT NULL DEFAULT 0 CHECK (aliquota_cbs_bps >= 0),
  aliquota_ibs_bps INTEGER NOT NULL DEFAULT 0 CHECK (aliquota_ibs_bps >= 0),
  vigencia_inicio DATE NOT NULL,
  vigencia_fim DATE NOT NULL,
  chave VARCHAR(64) NOT NULL DEFAULT '',
  versao VARCHAR(32) NOT NULL DEFAULT '',
  origem VARCHAR(32) NOT NULL DEFAULT 'IBPT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ncm, vigencia_inicio, vigencia_fim)
);

CREATE INDEX IF NOT EXISTS ibpt_rates_ncm_vigencia_idx
  ON ibpt_rates (ncm, vigencia_inicio, vigencia_fim);
