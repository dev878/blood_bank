-- Migration 007: Create blood urgent requests table

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'request_status') THEN
        CREATE TYPE request_status AS ENUM ('pending', 'partial', 'fulfilled', 'cancelled');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'urgency_level') THEN
        CREATE TYPE urgency_level AS ENUM ('routine', 'urgent', 'critical');
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS blood_requests (
  id              SERIAL PRIMARY KEY,
  hospital_id     INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  blood_group     VARCHAR(5) NOT NULL,
  units_required  INTEGER NOT NULL CHECK (units_required > 0),
  units_fulfilled INTEGER NOT NULL DEFAULT 0,
  urgency         urgency_level NOT NULL DEFAULT 'routine',
  status          request_status NOT NULL DEFAULT 'pending',
  patient_name    VARCHAR(255),
  patient_gender  VARCHAR(20),
  diagnosis       TEXT,
  required_by     TIMESTAMP WITH TIME ZONE NOT NULL,
  notes           TEXT,
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_hospital ON blood_requests(hospital_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON blood_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_blood ON blood_requests(blood_group);
