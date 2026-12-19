-- Migration 011: Create dispatch logs table for blood units fulfillment auditing

CREATE TABLE IF NOT EXISTS dispatch_logs (
  id               SERIAL PRIMARY KEY,
  request_id       INTEGER REFERENCES blood_requests(id) ON DELETE CASCADE,
  blood_bank_id    INTEGER REFERENCES blood_banks(id) ON DELETE CASCADE,
  inventory_id     INTEGER REFERENCES inventory(id) ON DELETE SET NULL,
  units_dispatched NUMERIC(4,2) NOT NULL,
  dispatched_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  dispatched_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispatch_logs_request ON dispatch_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_logs_bank ON dispatch_logs(blood_bank_id);
