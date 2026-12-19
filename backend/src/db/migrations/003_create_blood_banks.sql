-- Migration 003: Create blood banks table

CREATE TABLE IF NOT EXISTS blood_banks (
  id             SERIAL PRIMARY KEY,
  user_id        INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           VARCHAR(255) NOT NULL,
  address        TEXT NOT NULL,
  phone          VARCHAR(20),
  license_number VARCHAR(100),
  is_active      BOOLEAN DEFAULT true,
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blood_banks_user_id ON blood_banks(user_id);
