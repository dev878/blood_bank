const { describe, it, mock } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const {
  DONATION_GAP_DAYS,
  checkEligibility,
  calculateNextEligibleDate,
} = require('../shared/utils/eligibility.utils');

const {
  VALID_BLOOD_TYPES,
  VALID_ROLES,
  parsePositiveInt,
  clampLimit,
  isValidEmail,
} = require('../shared/utils/validators');

const {
  resolveJwtSecret,
  verifyToken,
  requireRole,
  JWT_SECRET,
} = require('../shared/middleware/auth.middleware');

const {
  verifyInternalSecret,
} = require('../services/notification-service/src/routes/notification.routes');

const {
  resolveRoute,
  isOriginAllowed,
  createRateLimiter,
  sanitizeProxyHeaders,
} = require('../gateway');

const pool = require('../shared/db/pool');
const donationController = require('../services/inventory-service/src/controllers/donation.controller');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Eligibility Utilities', () => {
  it('treats donor with no prior donation as immediately eligible', () => {
    const result = checkEligibility(null);
    assert.equal(result.eligible, true);
    assert.equal(result.nextEligibleDate, null);
    assert.equal(result.daysRemaining, 0);
  });

  it('enforces 56-day WHO/Red Cross cooldown gap', () => {
    const recent = new Date();
    recent.setDate(recent.getDate() - 10);
    const result = checkEligibility(recent);
    assert.equal(result.eligible, false);
    assert.ok(result.daysRemaining >= 45 && result.daysRemaining <= 47);

    const old = new Date();
    old.setDate(old.getDate() - (DONATION_GAP_DAYS + 2));
    assert.equal(checkEligibility(old).eligible, true);
  });

  it('calculates next eligible date +56 days cleanly', () => {
    const base = '2026-01-01T00:00:00.000Z';
    const next = calculateNextEligibleDate(base);
    const diffDays = Math.round((next - new Date(base)) / (1000 * 60 * 60 * 24));
    assert.equal(diffDays, 56);
  });
});

describe('Input Validators', () => {
  it('accepts strictly positive integer IDs and rejects malformed inputs', () => {
    assert.equal(parsePositiveInt('42'), 42);
    assert.equal(parsePositiveInt(7), 7);
    assert.equal(parsePositiveInt('0'), null);
    assert.equal(parsePositiveInt('-3'), null);
    assert.equal(parsePositiveInt('12abc'), null);
    assert.equal(parsePositiveInt('NaN'), null);
    assert.equal(parsePositiveInt(null), null);
  });

  it('clamps pagination limit cleanly', () => {
    assert.equal(clampLimit(undefined, 20, 100), 20);
    assert.equal(clampLimit('5000', 20, 100), 100);
    assert.equal(clampLimit('25', 20, 100), 25);
  });

  it('validates email strings and blood types', () => {
    assert.equal(isValidEmail('donor@example.com'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(VALID_BLOOD_TYPES.includes('O+'), true);
    assert.equal(VALID_ROLES.includes('blood_bank_staff'), true);
  });
});

describe('Auth Middleware & Fail-Closed Production Guards', () => {
  it('fails closed in production when JWT_SECRET is missing or placeholder', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_SECRET;
      assert.throws(() => resolveJwtSecret(), /JWT_SECRET/);

      process.env.JWT_SECRET = 'dev_secret_change_me';
      assert.throws(() => resolveJwtSecret(), /JWT_SECRET/);

      process.env.JWT_SECRET = 'a-strong-random-production-secret-32chars';
      assert.equal(resolveJwtSecret(), 'a-strong-random-production-secret-32chars');
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });

  it('verifies JWT tokens and enforces role authorization cleanly', () => {
    const missingRes = createMockRes();
    verifyToken({ headers: {} }, missingRes, () => {});
    assert.equal(missingRes.statusCode, 401);

    const token = jwt.sign({ id: 99, role: 'donor' }, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    let nextCalled = false;
    verifyToken(req, createMockRes(), () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 99);

    const roleRes = createMockRes();
    requireRole('blood_bank_staff')(req, roleRes, () => {});
    assert.equal(roleRes.statusCode, 403);
    assert.equal(roleRes.body.required, undefined);
  });
});

describe('Internal Notification Secret Verification', () => {
  it('rejects unconfigured or mismatched x-internal-secret in production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.INTERNAL_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.INTERNAL_SECRET;

      // Must fail closed even if caller omits header too
      const resNoSecret = createMockRes();
      verifyInternalSecret({ headers: {} }, resNoSecret, () => {});
      assert.equal(resNoSecret.statusCode, 403);

      process.env.INTERNAL_SECRET = 'super-secret-internal-key-123';
      const resBad = createMockRes();
      verifyInternalSecret({ headers: { 'x-internal-secret': 'wrong' } }, resBad, () => {});
      assert.equal(resBad.statusCode, 403);

      let passed = false;
      verifyInternalSecret(
        { headers: { 'x-internal-secret': 'super-secret-internal-key-123' } },
        createMockRes(),
        () => { passed = true; }
      );
      assert.equal(passed, true);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.INTERNAL_SECRET;
      else process.env.INTERNAL_SECRET = prevSecret;
    }
  });
});

describe('Donation Controller IDOR Guard', () => {
  it('blocks donor from reading another donor record while allowing owner and staff', async () => {
    const queryMock = mock.method(pool, 'query', async () => ({
      rows: [{ id: 10, donor_id: 5, donor_user_id: 101, blood_type: 'O+', staff_notes: 'internal' }],
    }));

    try {
      // Invalid ID -> 400 before hitting DB
      const badIdRes = createMockRes();
      await donationController.getDonation({ params: { id: 'abc' }, user: { id: 101, role: 'donor' } }, badIdRes);
      assert.equal(badIdRes.statusCode, 400);

      // Different donor -> 403 IDOR blocked
      const otherDonorRes = createMockRes();
      await donationController.getDonation({ params: { id: '10' }, user: { id: 202, role: 'donor' } }, otherDonorRes);
      assert.equal(otherDonorRes.statusCode, 403);

      // Owner donor -> 200 without staff_notes
      const ownerRes = createMockRes();
      await donationController.getDonation({ params: { id: '10' }, user: { id: 101, role: 'donor' } }, ownerRes);
      assert.equal(ownerRes.statusCode, 200);
      assert.equal(ownerRes.body.donation.staff_notes, undefined);

      // Staff -> 200 with staff_notes
      const staffRes = createMockRes();
      await donationController.getDonation({ params: { id: '10' }, user: { id: 999, role: 'blood_bank_staff' } }, staffRes);
      assert.equal(staffRes.statusCode, 200);
      assert.equal(staffRes.body.donation.staff_notes, 'internal');
    } finally {
      queryMock.mock.restore();
    }
  });
});

describe('API Gateway Security Controls', () => {
  it('matches known prefixes and rejects unknown paths', () => {
    assert.equal(resolveRoute('/api/auth/login')?.port, 3001);
    assert.equal(resolveRoute('/api/inventory/availability')?.port, 3002);
    assert.equal(resolveRoute('/api/requests/all')?.port, 3003);
    assert.equal(resolveRoute('/api/notifications')?.port, 3004);
    assert.equal(resolveRoute('/admin/secrets'), null);
  });

  it('strips external x-internal-secret before forwarding upstream', () => {
    const cleaned = sanitizeProxyHeaders({
      host: 'blood-bank-eync.onrender.com',
      authorization: 'Bearer abc',
      'x-internal-secret': 'spoofed',
    });
    assert.equal(cleaned['x-internal-secret'], undefined);
    assert.equal(cleaned.host, undefined);
    assert.equal(cleaned.authorization, 'Bearer abc');
  });

  it('enforces CORS allowlist and auth rate limits', () => {
    assert.equal(isOriginAllowed('https://blood-bank-frontend-chi.vercel.app'), true);
    assert.equal(isOriginAllowed('https://evil.attacker.example'), false);

    const limiter = createRateLimiter({ windowMs: 60000, max: 2 });
    assert.equal(limiter('1.2.3.4:/api/auth/login').allowed, true);
    assert.equal(limiter('1.2.3.4:/api/auth/login').allowed, true);
    assert.equal(limiter('1.2.3.4:/api/auth/login').allowed, false);
  });
});
