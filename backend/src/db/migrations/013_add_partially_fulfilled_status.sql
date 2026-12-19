-- Migration 013: Ensure partially_fulfilled exists on request_status enum
ALTER TYPE request_status ADD VALUE IF NOT EXISTS 'partially_fulfilled';
