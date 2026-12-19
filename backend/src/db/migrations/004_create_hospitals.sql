-- Migration 004: Create hospitals table

CREATE TABLE IF NOT EXISTS hospitals (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hospital_name   VARCHAR(255) NOT NULL,
  registration_no VARCHAR(100),
  address         TEXT NOT NULL,
  city            VARCHAR(100) NOT NULL,
  state           VARCHAR(100) NOT NULL,
  zip_code        VARCHAR(20),
  is_verified     BOOLEAN DEFAULT false,
  latitude        DECIMAL(10,8),
  longitude       DECIMAL(11,8),
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hospitals_user_id ON hospitals(user_id);
CREATE INDEX IF NOT EXISTS idx_hospitals_city ON hospitals(city);
