-- Migration 014: Clinical components, TTI quarantine, cross-match reservations, pre-donation screening & timed deferral
-- Strictly idempotent for live production databases (Render / Supabase)

ALTER TYPE inventory_status ADD VALUE IF NOT EXISTS 'discarded';
ALTER TYPE inventory_status ADD VALUE IF NOT EXISTS 'quarantine';

ALTER TABLE donations
  ADD COLUMN IF NOT EXISTS component_type VARCHAR(32) NOT NULL DEFAULT 'Whole Blood',
  ADD COLUMN IF NOT EXISTS tti_status VARCHAR(24) NOT NULL DEFAULT 'cleared';

ALTER TABLE inventory
  ADD COLUMN IF NOT EXISTS component_type VARCHAR(32) NOT NULL DEFAULT 'Whole Blood',
  ADD COLUMN IF NOT EXISTS tti_status VARCHAR(24) NOT NULL DEFAULT 'cleared';

ALTER TABLE donors
  ADD COLUMN IF NOT EXISTS deferral_until DATE,
  ADD COLUMN IF NOT EXISTS screening_answers JSONB,
  ADD COLUMN IF NOT EXISTS screening_passed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_screened_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS staff_notes_bank_id INTEGER REFERENCES blood_banks(id) ON DELETE SET NULL;

ALTER TABLE blood_requests
  ADD COLUMN IF NOT EXISTS component_type VARCHAR(32) NOT NULL DEFAULT 'Whole Blood';

CREATE TABLE IF NOT EXISTS inventory_reservations (
  id                SERIAL PRIMARY KEY,
  request_id        INTEGER NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
  inventory_id      INTEGER NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
  blood_bank_id     INTEGER NOT NULL REFERENCES blood_banks(id) ON DELETE CASCADE,
  units_reserved    NUMERIC(4,2) NOT NULL CHECK (units_reserved > 0),
  crossmatch_status VARCHAR(24) NOT NULL DEFAULT 'compatible',
  crossmatch_notes  TEXT,
  expires_at        TIMESTAMPTZ NOT NULL,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_component_type ON inventory(component_type);
CREATE INDEX IF NOT EXISTS idx_inventory_tti_status ON inventory(tti_status);
CREATE INDEX IF NOT EXISTS idx_requests_component_type ON blood_requests(component_type);
CREATE INDEX IF NOT EXISTS idx_reservations_request ON inventory_reservations(request_id);
CREATE INDEX IF NOT EXISTS idx_reservations_inventory ON inventory_reservations(inventory_id);
CREATE INDEX IF NOT EXISTS idx_reservations_bank ON inventory_reservations(blood_bank_id);
