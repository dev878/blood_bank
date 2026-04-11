-- ============================================
-- Commit 7: Notifications table migration
-- Run this against your PostgreSQL database
-- ============================================

CREATE TABLE IF NOT EXISTS notifications (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          VARCHAR(64) NOT NULL,           -- e.g. 'donor_approved', 'request_fulfilled'
  title         VARCHAR(255),
  message       TEXT NOT NULL,
  meta          JSONB,                          -- optional extra payload
  read          BOOLEAN NOT NULL DEFAULT FALSE,
  read_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id   ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread    ON notifications(user_id, read) WHERE read = FALSE;
