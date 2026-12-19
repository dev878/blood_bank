-- Migration 009: Add ABHA ID to users table

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS abha_id VARCHAR(20) UNIQUE;

CREATE INDEX IF NOT EXISTS idx_users_abha_id ON users(abha_id);
