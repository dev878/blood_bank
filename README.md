# BloodBridge — Blood Bank Management System

> A production-grade, microservices-based blood bank management platform connecting donors, blood banks, and hospitals in a unified lifecycle.

---

## 🏗️ Architecture Overview

BloodBridge is a **Node.js microservices monorepo** with a **React + Vite** frontend. Services communicate over HTTP.

```
bloodbridge/
├── services/
│   ├── donor-service/        # Port 3001 — Auth, donor profiles, eligibility
│   ├── inventory-service/    # Port 3002 — Donations, FIFO inventory, expiry
│   ├── request-service/      # Port 3003 — Hospital registration, blood requests, fulfillment
│   └── notification-service/ # Port 3004 — In-app notifications (Commit 7)
├── shared/
│   ├── db/pool.js            # Shared PostgreSQL pool (Supabase)
│   ├── middleware/           # JWT auth middleware
│   └── utils/                # eligibility.utils.js, notify.js
├── frontend/                 # React + Vite + Tailwind CSS
└── docs/
    └── migrations/           # SQL migration files
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL (or a Supabase project)

### 1. Clone & Install

```bash
git clone <repo-url>
cd 2026-piet-blood-bank-inventory-02
npm install          # installs root + all workspaces
```

### 2. Environment Setup

Copy `.env.example` to `.env` and fill in your values:

```env
DATABASE_URL=postgresql://...
JWT_SECRET=your_jwt_secret
INTERNAL_SECRET=bloodbridge-internal-secret
DONOR_SERVICE_PORT=3001
INVENTORY_SERVICE_PORT=3002
REQUEST_SERVICE_PORT=3003
NOTIFICATION_SERVICE_PORT=3004
```

### 3. Run Database Migrations

```bash
node migrate.js
# Also run docs/migrations/07_notifications.sql for Commit 7
```

### 4. Start Services

Open 5 separate terminals (or use a process manager like PM2):

```bash
npm run dev:donor          # Donor service on :3001
npm run dev:inventory      # Inventory service on :3002
npm run dev:request        # Request service on :3003
npm run dev:notification   # Notification service on :3004
npm run dev:frontend       # React frontend on :5173
```

---

## 📋 API Reference (Summary)

### Donor Service `:3001`
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | Public | Register user |
| POST | `/api/auth/login` | Public | Login |
| GET | `/api/auth/me` | Any | Get current user |
| POST | `/api/donors` | donor | Create donor profile |
| GET | `/api/donors/me` | donor | My profile |
| GET | `/api/donors/:id` | donor/staff | Get donor |
| GET | `/api/donors/:id/eligibility` | donor/staff | Eligibility check |
| GET | `/api/donors/:id/health-passport` | donor/staff | Health passport |
| PATCH | `/api/donors/:id/approve` | staff | Approve donor |
| PATCH | `/api/donors/:id/defer` | staff | Defer donor |

### Inventory Service `:3002`
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/donations` | staff | Record donation + update inventory |
| GET | `/api/donations` | staff/donor | List donations |
| GET | `/api/inventory` | staff | List inventory |
| GET | `/api/inventory/availability` | staff/hospital | Blood availability |
| GET | `/api/inventory/expiring` | staff | Expiring units alert |
| GET | `/api/inventory/wastage` | staff | Wastage log |

### Request Service `:3003`
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/hospitals/register` | hospital_admin | Register hospital |
| POST | `/api/requests` | hospital_admin | Create blood request |
| GET | `/api/requests/my-requests` | hospital_admin | My requests |
| GET | `/api/requests/all` | staff | All requests (priority sorted) |
| PATCH | `/api/requests/:id/fulfill` | staff | Fulfill / partial fulfill |

### Notification Service `:3004`
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/notifications/send` | Internal | Push notification (x-internal-secret) |
| GET | `/api/notifications` | Any auth | List my notifications |
| PATCH | `/api/notifications/:id/read` | Any auth | Mark one as read |
| PATCH | `/api/notifications/read-all` | Any auth | Mark all as read |
| DELETE | `/api/notifications/:id` | Any auth | Delete notification |

---

## 👤 Roles

| Role | Access |
|------|--------|
| `donor` | Register, manage profile, view donation history, check eligibility, view health passport |
| `blood_bank_staff` | Manage donors, record donations, manage inventory, fulfill requests, view wastage |
| `hospital_admin` | Register hospital, submit blood requests, track request status |

---

## 🧪 Testing & Verification

```bash
# Run unit & security regression tests (Node native test runner)
npm test

# Build frontend production bundle
npm run build:frontend
```

## 🛡️ Production Security & Deployment

- **Gateway (`gateway.js`)**: Enforces `ALLOWED_ORIGINS` CORS allowlist, strips client-supplied `x-internal-secret`, rate-limits `/api/auth/login` and `/api/auth/register` (30 requests / 15 min per IP), caps request body size at 1 MiB, and forwards `SIGINT`/`SIGTERM` cleanly to child services.
- **Fail-Closed Secrets**: `NODE_ENV=production` requires a non-placeholder `JWT_SECRET` (`>= 16` chars) and `DATABASE_URL`; `/api/notifications/send` validates `INTERNAL_SECRET` via `crypto.timingSafeEqual`.
- **Docker**: Multi-workspace container image defined in [`Dockerfile`](./Dockerfile) exposing `:10000` with `/health` check.
- **CI**: GitHub Actions workflow in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) runs `npm test` and `npm run build:frontend` on every push and PR.