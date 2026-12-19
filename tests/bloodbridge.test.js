const { describe, it, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const {
  DONATION_GAP_DAYS,
  checkEligibility,
  calculateNextEligibleDate,
} = require('../backend/src/utils/eligibility');

const {
  VALID_BLOOD_TYPES,
  VALID_ROLES,
  parsePositiveInt,
  clampLimit,
  isValidEmail,
  isValidAbhaId,
  parseFiniteNumber,
} = require('../backend/src/utils/validators');

const {
  resolveJwtSecret,
  resolveConnectionString,
  isOriginAllowed,
} = require('../backend/src/config/env');

const { shouldUseSsl } = require('../backend/src/config/db');
const { verifyToken, requireRole } = require('../backend/src/middleware/auth');
const { createRateLimiter } = require('../backend/src/middleware/rateLimit');
const { errorHandler, mapPgError } = require('../backend/src/middleware/errorHandler');
const AppError = require('../backend/src/errors/AppError');
const {
  runMigrations,
  computeChecksum,
  requiresOutsideTransaction,
} = require('../backend/src/db/migrate');

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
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
    recent.setUTCDate(recent.getUTCDate() - 10);
    const result = checkEligibility(recent);
    assert.equal(result.eligible, false);
    assert.ok(result.daysRemaining >= 45 && result.daysRemaining <= 47);

    const old = new Date();
    old.setUTCDate(old.getUTCDate() - (DONATION_GAP_DAYS + 2));
    assert.equal(checkEligibility(old).eligible, true);
  });

  it('calculates next eligible date +56 days cleanly in UTC', () => {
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
    assert.equal(parsePositiveInt(1.5), null);
    assert.equal(parsePositiveInt(null), null);
  });

  it('clamps pagination limit cleanly', () => {
    assert.equal(clampLimit(undefined, 20, 100), 20);
    assert.equal(clampLimit('5000', 20, 100), 100);
    assert.equal(clampLimit('25', 20, 100), 25);
  });

  it('validates email, ABHA ID, blood types, roles, and finite numbers (including 0)', () => {
    assert.equal(isValidEmail('donor@example.com'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(isValidAbhaId('12-3456-7890-1234'), true);
    assert.equal(isValidAbhaId('1234'), false);
    assert.equal(VALID_BLOOD_TYPES.includes('O+'), true);
    assert.equal(VALID_ROLES.includes('blood_bank_staff'), true);

    assert.equal(parseFiniteNumber(0), 0);
    assert.equal(parseFiniteNumber('0'), 0);
    assert.equal(parseFiniteNumber('13.2'), 13.2);
    assert.equal(parseFiniteNumber(''), null);
    assert.equal(parseFiniteNumber(null), null);
    assert.equal(parseFiniteNumber(Infinity), null);
    assert.equal(parseFiniteNumber(NaN), null);
  });
});

describe('Environment & SSL Config Guards', () => {
  it('fails closed in production when JWT_SECRET or DATABASE_URL is missing/placeholder', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    const prevDb = process.env.DATABASE_URL;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_SECRET;
      delete process.env.DATABASE_URL;

      assert.throws(() => resolveJwtSecret(), /JWT_SECRET/);
      assert.throws(() => resolveConnectionString(), /DATABASE_URL/);

      process.env.JWT_SECRET = 'your_jwt_secret_here_change_in_production';
      assert.throws(() => resolveJwtSecret(), /JWT_SECRET/);

      process.env.JWT_SECRET = 'a-strong-random-production-secret-32chars';
      process.env.DATABASE_URL = 'postgresql://user:pass@db.supabase.co:5432/postgres';
      assert.equal(resolveJwtSecret(), 'a-strong-random-production-secret-32chars');
      assert.equal(resolveConnectionString(), 'postgresql://user:pass@db.supabase.co:5432/postgres');
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
      if (prevDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDb;
    }
  });

  it('enables SSL for non-localhost DATABASE_URL and disables for localhost', () => {
    assert.equal(shouldUseSsl('postgresql://postgres:pass@localhost:5432/bloodbridge'), false);
    assert.equal(shouldUseSsl('postgresql://postgres:pass@127.0.0.1:5432/bloodbridge'), false);
    assert.equal(shouldUseSsl('postgresql://postgres:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres'), true);
  });

  it('enforces strict CORS allowlist + ALLOWED_ORIGINS + Vercel preview origins', () => {
    const prevAllowed = process.env.ALLOWED_ORIGINS;
    try {
      process.env.ALLOWED_ORIGINS = 'https://custom.bloodbridge.org';
      assert.equal(isOriginAllowed('https://blood-bank-frontend-chi.vercel.app'), true);
      assert.equal(isOriginAllowed('https://blood-bank-frontend-abc123-dev878s-projects.vercel.app'), true);
      assert.equal(isOriginAllowed('https://custom.bloodbridge.org'), true);
      assert.equal(isOriginAllowed('https://evil.attacker.example'), false);
    } finally {
      if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = prevAllowed;
    }
  });
});

describe('Auth, Rate Limiter & Error Handler Middleware', () => {
  it('verifies JWT tokens and enforces role authorization without leaking required roles', () => {
    const missingRes = createMockRes();
    verifyToken({ headers: {} }, missingRes, () => {});
    assert.equal(missingRes.statusCode, 401);

    const token = jwt.sign({ id: 99, role: 'donor' }, resolveJwtSecret());
    const req = { headers: { authorization: `Bearer ${token}` } };
    let nextCalled = false;
    verifyToken(req, createMockRes(), () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 99);

    const roleRes = createMockRes();
    requireRole('blood_bank_staff')(req, roleRes, () => {});
    assert.equal(roleRes.statusCode, 403);
    assert.equal(roleRes.body.required, undefined);
  });

  it('enforces rate limit and evicts expired keys', () => {
    const limiter = createRateLimiter({ windowMs: 1000, max: 2, maxTrackedKeys: 2 });
    const t0 = 1_000_000;
    assert.equal(limiter.check('1.1.1.1:/login', t0).allowed, true);
    assert.equal(limiter.check('1.1.1.1:/login', t0).allowed, true);
    assert.equal(limiter.check('1.1.1.1:/login', t0).allowed, false);

    assert.equal(limiter.check('2.2.2.2:/login', t0).allowed, true);
    // Advance past windowMs -> expired keys evicted on insert
    assert.equal(limiter.check('3.3.3.3:/login', t0 + 1500).allowed, true);
    assert.equal(limiter._store.has('1.1.1.1:/login'), false);
    assert.equal(limiter._store.has('2.2.2.2:/login'), false);
    assert.equal(limiter._store.has('3.3.3.3:/login'), true);
  });

  it('maps PostgreSQL error codes (23505->409, 23503->400, 22P02->400) and AppError', () => {
    assert.deepEqual(mapPgError({ code: '23505' }).statusCode, 409);
    assert.deepEqual(mapPgError({ code: '23503' }).statusCode, 400);
    assert.deepEqual(mapPgError({ code: '22P02' }).statusCode, 400);

    const res1 = createMockRes();
    errorHandler({ code: '23505' }, {}, res1, () => {});
    assert.equal(res1.statusCode, 409);

    const res2 = createMockRes();
    errorHandler(AppError.conflict('Duplicate item'), {}, res2, () => {});
    assert.equal(res2.statusCode, 409);
    assert.equal(res2.body.error, 'Duplicate item');
  });
});

describe('Migration Runner (schema_migrations, SHA-256, advisory lock)', () => {
  it('tracks checksums, acquires/releases advisory lock, and fails on checksum mismatch', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-mig-'));
    try {
      const sql1 = 'CREATE TABLE IF NOT EXISTS test_a (id SERIAL PRIMARY KEY);';
      const sql2 = "ALTER TYPE request_status ADD VALUE IF NOT EXISTS 'partially_fulfilled';";
      fs.writeFileSync(path.join(tmpDir, '001_a.sql'), sql1, 'utf8');
      fs.writeFileSync(path.join(tmpDir, '002_b.sql'), sql2, 'utf8');

      assert.equal(requiresOutsideTransaction(sql1), false);
      assert.equal(requiresOutsideTransaction(sql2), true);

      const executed = [];
      const appliedRows = [];
      const fakeClient = {
        async query(sql, params) {
          executed.push(sql.trim());
          if (sql.includes('SELECT filename, checksum FROM schema_migrations')) {
            return { rows: appliedRows };
          }
          if (sql.startsWith('INSERT INTO schema_migrations')) {
            appliedRows.push({ filename: params[0], checksum: params[1] });
          }
          return { rows: [] };
        },
      };

      const applied = await runMigrations({ migrationsDir: tmpDir, client: fakeClient });
      assert.deepEqual(applied, ['001_a.sql', '002_b.sql']);
      assert.ok(executed.some((s) => s.includes('pg_advisory_lock')));
      assert.ok(executed.some((s) => s.includes('pg_advisory_unlock')));

      // Re-run with unchanged files -> 0 applied
      const secondRun = await runMigrations({ migrationsDir: tmpDir, client: fakeClient });
      assert.deepEqual(secondRun, []);

      // Tamper with 001_a.sql -> throws checksum mismatch and still unlocks advisory lock
      fs.writeFileSync(path.join(tmpDir, '001_a.sql'), `${sql1}\n-- modified`, 'utf8');
      assert.notEqual(computeChecksum(sql1), computeChecksum(`${sql1}\n-- modified`));
      await assert.rejects(
        () => runMigrations({ migrationsDir: tmpDir, client: fakeClient }),
        /Checksum mismatch/
      );
      assert.ok(executed[executed.length - 1].includes('pg_advisory_unlock'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
