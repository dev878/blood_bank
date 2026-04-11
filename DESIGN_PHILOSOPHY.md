# BloodBridge — Design Philosophy

## 1. Microservices Over a Monolith — But With Shared Infrastructure

We split the system into four services by **domain boundary**, not by technical layer:
- **donor-service** owns identity and eligibility
- **inventory-service** owns blood stock and donation lifecycle
- **request-service** owns hospital interactions and fulfillment
- **notification-service** handles cross-cutting communication concerns

Each service has its own `index.js` entry point and port. They **share a single PostgreSQL pool** (`shared/db/pool.js`) and JWT middleware (`shared/middleware/auth.middleware.js`) rather than duplicating infra code. This is a pragmatic choice for a team-size project — it avoids distributed transaction complexity while keeping domain boundaries clean.

---

## 2. JWT in Memory — Never in localStorage

The frontend stores the JWT **entirely in React state**. On page refresh, the token is lost and the user must log in again. This is a deliberate trade-off:

- **Eliminates XSS token theft** — `localStorage` is readable by any injected script. React state is not.
- **Simpler than HttpOnly cookies** — no CSRF token management required.
- For a production system with persistent sessions, we would switch to **HttpOnly, SameSite=Strict cookies**.

---

## 3. Fire-and-Forget Notifications

The `notify()` helper in `shared/utils/notify.js` sends an HTTP POST to the notification service and resolves immediately — it **never throws** even if the notification service is down:

```js
req.on('error', (err) => {
  console.warn('[notify] Could not reach notification-service:', err.message);
  resolve(); // proceed anyway
});
```

This is intentional: a notification failure must **never** roll back a donation or a fulfillment. The primary operation is the source of truth. Notifications are best-effort.

---

## 4. FIFO Inventory Dispatch

When fulfilling a blood request, we always take from the **oldest available inventory rows first** (`ORDER BY collection_date ASC`). This minimises wastage by ensuring blood closest to its 42-day CPDA-1 expiry is dispatched before newer stock.

The query also uses `FOR UPDATE` locking to prevent two concurrent fulfillment requests from double-allocating the same inventory row under load.

---

## 5. Atomic Transactions Everywhere

Every multi-step write uses an explicit `BEGIN / COMMIT / ROLLBACK` block:
- Recording a donation creates both a `donations` row and an `inventory` row atomically
- Fulfilling a request decrements inventory rows and inserts `dispatch_logs` rows atomically
- If any step fails, the entire operation rolls back — no partial state

---

## 6. Gender-Aware Hemoglobin Validation

Hemoglobin thresholds differ by gender per WHO blood donation guidelines:

| Gender | Minimum Hb |
|--------|-----------|
| Male | 13.0 g/dL |
| Female / Other / Unknown | 12.5 g/dL |

This is enforced **server-side** in `donation.controller.js`, not just in the UI, so it cannot be bypassed by API clients.

---

## 7. Role Separation Is Enforced at the Route Level

Every route declares its allowed roles using `requireRole(...)` middleware. The JWT payload's `role` field is verified server-side on every request. The frontend's `ProtectedRoute` is a convenience layer for UX — it is **not** the security boundary.

---

## 8. Internal Service Communication via Secret Header

The notification service's `/send` endpoint is not publicly exposed via JWT — it uses a separate `x-internal-secret` header. This means:
- External clients (even authenticated ones) cannot inject fake notifications
- Services can call each other without re-implementing user JWT auth for internal calls
- In a production environment, this secret would rotate and services would run in a private VPC

---

## 9. CSS Design System + Tailwind Coexistence

The frontend uses a **custom CSS design system** (`index.css`) of semantic class names (`.btn-primary`, `.badge-success`, `.card`, etc.) alongside Tailwind utility classes. The custom system provides consistent theming via CSS custom properties (`--color-primary`, `--bg-card`, etc.) while Tailwind is available for layout and spacing utilities. This avoids the "class soup" problem of utility-only CSS at the cost of some initial setup.
