-- Migration 010: Create inventory wastage log table
-- Tracks discarded/expired blood units for audit and reporting

CREATE TABLE IF NOT EXISTS inventory_wastage_log (
  id              SERIAL PRIMARY KEY,
  inventory_id    INTEGER REFERENCES inventory(id),
  blood_type      VARCHAR(5) NOT NULL,
  units_wasted    NUMERIC(4,2) NOT NULL,
  reason          TEXT NOT NULL,
  discarded_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_wastage_blood_type ON inventory_wastage_log(blood_type);
CREATE INDEX idx_wastage_date ON inventory_wastage_log(created_at);
