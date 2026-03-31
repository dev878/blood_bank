# AI review — Commit 002

**Commit:** `feat(inventory): add donation recording, FIFO inventory management, and expiry date tracking`

**Date:** 2026-03-31

---

## What was built in this commit

- `shared/db/migrations/003_create_blood_banks.sql` — blood banks table
- `shared/db/migrations/005_create_donations.sql` — donations table with hemoglobin field
- `shared/db/migrations/006_create_inventory.sql` — inventory table with expiry, reservation, and CHECK constraints
- `services/inventory-service/` — full microservice: donation recording + inventory management
- `services/inventory-service/src/controllers/donation.controller.js` — transactional donation recording
- `services/inventory-service/src/controllers/inventory.controller.js` — FIFO inventory listing + availability aggregation
- Frontend: StaffDashboard.jsx, InventoryView.jsx, DonorHistory.jsx
- Updated API modules with donation and inventory endpoints

---

## AI assistance used

AI (Claude) was used to:
1. Draft the transactional donation recording flow (BEGIN → INSERT donation → INSERT inventory → UPDATE donor → COMMIT)
2. Suggest the inventory availability aggregation query with expiring_soon count
3. Generate the staff dashboard layout with stats cards and donation modal

---

## What was accepted

- The transaction pattern for donation recording was accepted. It correctly ensures atomicity: if any step fails, no partial data is written.
- The FIFO ordering (`ORDER BY expiry_date ASC`) was accepted — this is standard blood bank procedure.
- Expiry calculation (collection + 42 days) matches CPDA-1 whole blood shelf life.

## What was rejected or changed

- AI suggested a separate `blood_units` table with one row per physical unit. Rejected — this would create too many rows for demo purposes. Using `units_available` as a decimal on each inventory batch row is simpler and still supports FIFO.
- AI suggested adding Redis caching for inventory reads in this commit. Deferred to commit 7 (shared services) to keep this commit focused.

---

## Self-review notes

- The donation controller uses `pool.connect()` for transactions instead of `pool.query()`. This is correct — transactions require a dedicated client.
- `units_reserved` is initialized to 0 and will be used in commit 5 (request acceptance) to prevent double-allocation.
- The `CHECK` constraints on inventory ensure `units_available >= 0` at the database level, not just application level.
