-- Migration 005: Create donations table
-- Records individual blood donations from eligible donors

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'donation_type') THEN
    CREATE TYPE donation_type AS ENUM ('voluntary', 'replacement');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS donations (
  id                 SERIAL PRIMARY KEY,
  donor_id           INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
  blood_bank_id      INTEGER REFERENCES blood_banks(id) ON DELETE SET NULL,
  blood_type         VARCHAR(5) NOT NULL,
  units              NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  donation_type      donation_type NOT NULL DEFAULT 'voluntary',
  donation_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  hemoglobin_reading NUMERIC(4,1),
  staff_notes        TEXT,
  recorded_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON donations(donor_id);
CREATE INDEX IF NOT EXISTS idx_donations_blood_type ON donations(blood_type);
CREATE INDEX IF NOT EXISTS idx_donations_date ON donations(donation_date);
