# BloodBridge — Feature List

## ✅ Commit 1: Auth + Donor Registration + Eligibility

- **User registration** with role selection: `donor`, `blood_bank_staff`, `hospital_admin`
- **JWT authentication** — token stored in React memory (no localStorage, XSS-safe)
- **Two-step donor registration**: account creation → donor profile (blood type, DOB, address, gender)
- **Donor eligibility check**: 56-day cooldown enforced from last donation date
- **Status lifecycle**: `pending_review` → `eligible` / `deferred`
- **Role-based protected routes** → redirect to `/unauthorized` on role mismatch

---

## ✅ Commit 2: Donation Recording + FIFO Inventory + Expiry Fields

- **Donation recording** by blood bank staff with hemoglobin validation (WHO thresholds: ≥13 g/dL male, ≥12.5 g/dL female)
- **Automatic inventory creation** on donation with 42-day CPDA-1 shelf life expiry date
- **Donor trackers updated atomically**: `last_donation_date`, `next_eligible_date`, `total_donations`
- **FIFO inventory dispatch** — oldest units dispatched first when fulfilling requests

---

## ✅ Commit 3: Expiry Alert Job + Wastage Log + Health Passport API

- **Expiry alert endpoint** (`GET /api/inventory/expiring`) returns units expiring within 7 days
- **Wastage logging** — discarded/expired units tracked in wastage log with reason
- **Donor health passport** — complete donation history, eligibility history in a single view
- **Staff wastage dashboard** — view and analyze blood unit wastage over time

---

## ✅ Commit 4: Hospital Registration + Urgent Request Submission

- **Hospital registration** with admin user, name, address, city, state, registration number
- **Multi-blood-group request submission** in a single transaction
- **Urgency levels**: `routine`, `urgent`, `critical`
- **Requests sorted by urgency** in the staff view (critical first)
- **Patient metadata captured**: name, gender, diagnosis, required-by date, notes

---

## ✅ Commit 5: Broadcast Routing + Bank Accept/Partial Response Flow

- **Blood availability endpoint** (`GET /api/inventory/availability`) shows stock per blood type
- **Partial fulfillment support** — blood bank can fulfill a request in multiple dispatches
- **Over-fulfillment guard** — cannot dispatch more units than requested
- **Inventory locked with `FOR UPDATE`** during fulfillment to prevent race conditions

---

## ✅ Commit 6: Fulfillment Recording + Inventory Decrement + Audit Trail

- **Dispatch audit log** — every fulfillment creates a `dispatch_logs` row recording which inventory units were used
- **Multi-row inventory decrement** — spreads fulfillment across multiple inventory rows (FIFO)
- **Request status lifecycle**: `pending` → `partially_fulfilled` → `fulfilled`
- **Atomic transaction** wraps all inventory decrements and status updates

---

## ✅ Commit 7: Notification Service End-to-End

- **Dedicated notification microservice** on port 3004
- **In-app notifications stored in PostgreSQL** — persisted across sessions
- **Notifications fired for key events**:
  - Donor approved (`donor_approved`)
  - Donor deferred (`donor_deferred`)
  - Blood request fulfilled (`request_fulfilled`)
  - Partial supply dispatched (`request_partially_fulfilled`)
- **Fire-and-forget pattern** — notification failures never block the primary operation
- **Internal secret header** (`x-internal-secret`) protects the send endpoint from public access
- **User-facing API**: list, mark single/all as read, delete
- **Unread count** returned with every list request

---

## ✅ Commit 8: Documentation

- `README.md` — architecture overview, quick start, full API reference
- `FEATURES.md` — this file
- `DESIGN_PHILOSOPHY.md` — engineering decisions and rationale
- `docs/migrations/07_notifications.sql` — database migration for Commit 7
