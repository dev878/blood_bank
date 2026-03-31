# AI review — Commit 001

**Commit:** `feat(auth+donor): add authentication flow, donor registration, eligibility check, and RBAC middleware`

**Date:** 2026-03-31

---

## What was built in this commit

- `shared/db/migrations/001_create_users.sql` — users table with role enum
- `shared/db/migrations/002_create_donors.sql` — donors table with full profile fields
- `shared/utils/eligibility.utils.js` — pure eligibility calculation function
- `shared/middleware/auth.middleware.js` — verifyToken + requireRole
- `services/donor-service/src/controllers/auth.controller.js` — register, login, me
- `services/donor-service/src/controllers/donor.controller.js` — create, get, approve, defer, eligibility
- `services/donor-service/src/routes/` — all routes wired with middleware guards
- Frontend: Login.jsx, Register.jsx (donor), Profile.jsx, DonorSearch.jsx (staff), ProtectedRoute.jsx
- Frontend: api/client.js, api/index.js, context/AuthContext.jsx

---

## AI assistance used

AI (Claude) was used to:
1. Generate the initial SQL schema for users and donors tables
2. Draft the eligibility utility function
3. Suggest the `requireRole(...roles)` middleware factory pattern (variadic roles)
4. Generate the two-step donor registration form structure in React

---

## What was accepted from AI output

- The SQL schema was accepted with one change: AI suggested `VARCHAR(10)` for blood_type; changed to `VARCHAR(5)` since the longest value is `AB+`/`AB-` (3 chars) — `VARCHAR(5)` is more precise.
- The eligibility utility function logic was accepted as-is. The 56-day rule is confirmed against WHO guidelines.
- The `requireRole` pattern was accepted. Clean, readable, no over-engineering.
- The two-step registration form structure was accepted. Step 1 = account credentials, Step 2 = donor profile. This sequence makes sense because the user_id from step 1 is needed to create the donor record in step 2.

## What was rejected or changed

- AI initially suggested storing JWT in localStorage for simplicity. Rejected on security grounds — XSS vulnerability. Changed to React context (in-memory). Noted the trade-off (page refresh logs out) in DEVELOPMENT.md.
- AI suggested adding a `refresh_tokens` table in this commit. Deferred — out of scope for MVP, would add complexity without demo value. Logged as future improvement.
- AI generated a `GET /donors` (list all donors) endpoint with no pagination. Accepted for now with a note that this needs cursor pagination before production use.

---

## Self-review notes

- The eligibility check endpoint (`GET /donors/:id/eligibility`) is pure read — it does not update `next_eligible_date` on the donor record. The stored date is updated only when a donation is recorded. This is correct — eligibility is calculated, not stored, to avoid stale data.
- The deferral endpoint requires a `deferral_reason` field. This is enforced at the validator level, not just the controller. A deferral with no reason would be useless to the next staff member reviewing the record.
- `requireRole` accepts multiple roles as spread args — `requireRole('donor', 'blood_bank_staff')` works correctly.

---

## Questions for next commit

- Should `next_eligible_date` be recalculated dynamically on every read, or stored and updated on donation? Current approach: stored and updated. This is a denormalisation trade-off — faster reads, needs to stay in sync.
- Commit 002 will add donation recording. The donation controller will need to update `last_donation_date` and `next_eligible_date` on the donor record atomically with the donation insert. Plan to use a transaction.
