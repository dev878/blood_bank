-- Migration 006: Create inventory table
-- Each row is a blood unit batch with collection and expiry dates for FIFO dispatch
-- Expiry = collection_date + 42 days (CPDA-1 whole blood)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inventory_status') THEN
    CREATE TYPE inventory_status AS ENUM ('available', 'reserved', 'dispatched', 'expired');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS inventory (
  id              SERIAL PRIMARY KEY,
  blood_bank_id   INTEGER REFERENCES blood_banks(id) ON DELETE CASCADE,
  donation_id     INTEGER REFERENCES donations(id) ON DELETE CASCADE,
  blood_type      VARCHAR(5) NOT NULL,
  units_total     NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  units_available NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  units_reserved  NUMERIC(4,2) NOT NULL DEFAULT 0.00,
  collection_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date     DATE NOT NULL,
  status          inventory_status NOT NULL DEFAULT 'available',
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT chk_expiry_after_collection CHECK (expiry_date > collection_date),
  CONSTRAINT chk_units_available CHECK (units_available >= 0),
  CONSTRAINT chk_units_reserved CHECK (units_reserved >= 0)
);

CREATE INDEX IF NOT EXISTS idx_inventory_blood_type ON inventory(blood_type);
CREATE INDEX IF NOT EXISTS idx_inventory_status ON inventory(status);
CREATE INDEX IF NOT EXISTS idx_inventory_expiry ON inventory(expiry_date);
CREATE INDEX IF NOT EXISTS idx_inventory_blood_bank ON inventory(blood_bank_id);
