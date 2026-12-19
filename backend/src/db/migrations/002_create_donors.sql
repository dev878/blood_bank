-- Migration 002: Create donors table
-- Tracks donor profile, eligibility status, and lifecycle

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'donor_status') THEN
    CREATE TYPE donor_status AS ENUM ('pending_review', 'eligible', 'deferred', 'inactive');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS donors (
  id                  SERIAL PRIMARY KEY,
  user_id             INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blood_type          VARCHAR(5) NOT NULL CHECK (blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  gender              VARCHAR(20),
  date_of_birth       DATE NOT NULL,
  address             TEXT,
  status              donor_status NOT NULL DEFAULT 'pending_review',
  last_donation_date  DATE,
  next_eligible_date  DATE,
  deferral_reason     TEXT,
  total_donations     INTEGER DEFAULT 0,
  staff_notes         TEXT,
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_donors_user_id ON donors(user_id);
CREATE INDEX IF NOT EXISTS idx_donors_blood_type ON donors(blood_type);
CREATE INDEX IF NOT EXISTS idx_donors_status ON donors(status);
