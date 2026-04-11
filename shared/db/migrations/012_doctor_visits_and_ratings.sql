-- Migration 012: Add staff ratings, doctor visits, and prescriptions

-- 1. Add staff rating to donors
ALTER TABLE donors ADD COLUMN IF NOT EXISTS staff_rating INTEGER CHECK (staff_rating BETWEEN 1 AND 5);

-- 2. Doctor Visits table
CREATE TABLE IF NOT EXISTS doctor_visits (
  id                  SERIAL PRIMARY KEY,
  donor_id            INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
  hospital_id         INTEGER REFERENCES hospitals(id) ON DELETE SET NULL,
  visit_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  doctor_name         VARCHAR(255) NOT NULL,
  diagnosis_notes     TEXT,
  recorded_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doctor_visits_donor_id ON doctor_visits(donor_id);

-- 3. Prescriptions table
CREATE TABLE IF NOT EXISTS prescriptions (
  id                  SERIAL PRIMARY KEY,
  visit_id            INTEGER NOT NULL REFERENCES doctor_visits(id) ON DELETE CASCADE,
  medicine_name       VARCHAR(255) NOT NULL,
  dosage              VARCHAR(100),
  duration            VARCHAR(100),
  instructions        TEXT,
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_visit_id ON prescriptions(visit_id);
