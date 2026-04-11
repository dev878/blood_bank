-- Migration 009: Add ABHA ID to users table
-- We add it to the users table because authentication/login is handled against the users table.

ALTER TABLE users 
ADD COLUMN IF NOT EXISTS abha_id VARCHAR(20) UNIQUE;

-- Create an index to ensure fast lookups during login since we log in with either email or abha_id
CREATE INDEX IF NOT EXISTS idx_users_abha_id ON users(abha_id);
