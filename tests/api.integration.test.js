const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

const { pool } = require('../backend/src/config/db');
const { resolveJwtSecret } = require('../backend/src/config/env');
const { createApp } = require('../backend/src/app');

function makeToken(payload) {
  return jwt.sign(payload, resolveJwtSecret(), { expiresIn: '1h' });
}

async function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function apiFetch(baseUrl, path, { method = 'GET', token, body, origin } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

describe('BloodBridge Modular Monolith HTTP Integration', () => {
  let srv;
  let queryMock;
  let connectMock;

  beforeEach(async () => {
    srv = await startTestServer();
  });

  afterEach(async () => {
    if (queryMock) {
      queryMock.mock.restore();
      queryMock = null;
    }
    if (connectMock) {
      connectMock.mock.restore();
      connectMock = null;
    }
    await srv.close();
  });

  it('serves /health with DB connectivity check and applies security + CORS headers', async () => {
    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }] };
      return { rows: [] };
    });

    const okRes = await apiFetch(srv.baseUrl, '/health', {
      origin: 'https://blood-bank-frontend-chi.vercel.app',
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.database, 'connected');
    assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(okRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(
      okRes.headers.get('access-control-allow-origin'),
      'https://blood-bank-frontend-chi.vercel.app'
    );

    const badCors = await apiFetch(srv.baseUrl, '/health', {
      origin: 'https://evil.example',
    });
    assert.equal(badCors.status, 403);

    queryMock.mock.restore();
    queryMock = mock.method(pool, 'query', async () => {
      throw new Error('DB down');
    });
    const degradedRes = await apiFetch(srv.baseUrl, '/health');
    assert.equal(degradedRes.status, 503);
    assert.equal(degradedRes.body.database, 'disconnected');
  });

  it('does not expose /api/notifications/send and handles notification CRUD safely', async () => {
    const token = makeToken({ id: 7, role: 'donor' });
    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT COUNT(*)')) {
        return { rows: [{ count: '1' }] };
      }
      if (sql.includes('FROM notifications WHERE user_id')) {
        return { rows: [{ id: 1, user_id: 7, message: 'Hello', read: false }] };
      }
      if (sql.includes('UPDATE notifications') && sql.includes('WHERE id = $1')) {
        return { rows: [{ id: 1, user_id: 7, read: true }] };
      }
      if (sql.startsWith('UPDATE notifications')) {
        return { rows: [] };
      }
      if (sql.startsWith('DELETE FROM notifications')) {
        return { rows: [{ id: 1 }] };
      }
      return { rows: [] };
    });

    const sendRes = await apiFetch(srv.baseUrl, '/api/notifications/send', {
      method: 'POST',
      token,
      body: { user_id: 7, type: 'x', message: 'y' },
    });
    assert.equal(sendRes.status, 404);

    const listRes = await apiFetch(srv.baseUrl, '/api/notifications', { token });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.unread_count, 1);
    assert.equal(listRes.body.notifications.length, 1);

    const readOne = await apiFetch(srv.baseUrl, '/api/notifications/1/read', {
      method: 'PATCH',
      token,
    });
    assert.equal(readOne.status, 200);
    assert.equal(readOne.body.notification.read, true);

    const readAll = await apiFetch(srv.baseUrl, '/api/notifications/read-all', {
      method: 'PATCH',
      token,
    });
    assert.equal(readAll.status, 200);

    const delRes = await apiFetch(srv.baseUrl, '/api/notifications/1', {
      method: 'DELETE',
      token,
    });
    assert.equal(delRes.status, 200);
  });

  it('auto-creates blood_bank on staff registration and enforces ABHA duplicate 409', async () => {
    const queries = [];
    queryMock = mock.method(pool, 'query', async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('WHERE abha_id = $1') && params[0] === '12-1111-2222-3333') {
        return { rows: [{ id: 5 }] };
      }
      return { rows: [] };
    });

    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql, params) {
        queries.push({ sql, params });
        if (sql.startsWith('INSERT INTO users')) {
          return {
            rows: [{
              id: 22,
              email: params[0],
              role: params[2],
              full_name: params[3],
              phone: params[4],
              abha_id: params[5],
              created_at: new Date().toISOString(),
            }],
          };
        }
        if (sql.startsWith('INSERT INTO blood_banks')) {
          return { rows: [{ id: 9, name: params[1] }] };
        }
        return { rows: [] };
      },
      release() {},
    }));

    const dupAbha = await apiFetch(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        email: 'donor-new@example.com',
        password: 'password123',
        full_name: 'Donor New',
        role: 'donor',
        abha_id: '12-1111-2222-3333',
      },
    });
    assert.equal(dupAbha.status, 409);

    const staffReg = await apiFetch(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        email: 'staff@bank.org',
        password: 'password123',
        full_name: 'Staff User',
        role: 'blood_bank_staff',
        blood_bank_name: 'Metro Blood Center',
        blood_bank_address: '10 Health Blvd',
      },
    });
    assert.equal(staffReg.status, 201);
    assert.ok(staffReg.body.token);
    assert.equal(staffReg.body.user.blood_bank_id, 9);
    assert.equal(staffReg.body.user.blood_bank_name, 'Metro Blood Center');
    assert.ok(queries.some((q) => q.sql.includes('INSERT INTO blood_banks')));
  });

  it('supports login via identifier, rejects expected_role mismatch with 403, and enriches /api/auth/me', async () => {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('secret123', 4);
    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('WHERE LOWER(u.email) = LOWER($1) OR u.abha_id = $1')) {
        return {
          rows: [{
            id: 11,
            email: 'donor@example.com',
            password_hash: hash,
            role: 'donor',
            full_name: 'Donor One',
            phone: '9999999999',
            abha_id: '12-3456-7890-1234',
            blood_bank_id: null,
            blood_bank_name: null,
            hospital_id: null,
            hospital_name: null,
            donor_id: 4,
          }],
        };
      }
      if (sql.includes('WHERE u.id = $1')) {
        return {
          rows: [{
            id: 11,
            email: 'donor@example.com',
            role: 'donor',
            full_name: 'Donor One',
            phone: '9999999999',
            abha_id: '12-3456-7890-1234',
            blood_bank_id: null,
            blood_bank_name: null,
            hospital_id: null,
            hospital_name: null,
            donor_id: 4,
          }],
        };
      }
      return { rows: [] };
    });

    // Role mismatch returns 403 with actual_role
    const roleMismatch = await apiFetch(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '12-3456-7890-1234', password: 'secret123', expected_role: 'hospital_admin' },
    });
    assert.equal(roleMismatch.status, 403);
    assert.equal(roleMismatch.body.actual_role, 'donor');
    assert.match(roleMismatch.body.error, /Donor/i);

    const loginRes = await apiFetch(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '12-3456-7890-1234', password: 'secret123', expected_role: 'donor' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.token);
    assert.equal(loginRes.body.user.password_hash, undefined);

    const meRes = await apiFetch(srv.baseUrl, '/api/auth/me', { token: loginRes.body.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.abha_id, '12-3456-7890-1234');
    assert.equal(meRes.body.user.donor_id, 4);
  });

  it('supports POST /api/auth/demo sandbox seeding for all 3 roles and respects ENABLE_DEMO_SANDBOX=false', async () => {
    const inserted = [];
    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql, params) {
        inserted.push(sql);
        if (sql.startsWith('INSERT INTO users')) {
          return {
            rows: [{
              id: 50,
              email: params[0],
              role: params[2],
              full_name: params[3],
              phone: params[4],
              abha_id: params[5],
              created_at: new Date().toISOString(),
            }],
          };
        }
        if (sql.startsWith('INSERT INTO blood_banks')) {
          return { rows: [{ id: 71, name: params[1] }] };
        }
        if (sql.startsWith('INSERT INTO hospitals')) {
          return { rows: [{ id: 81, hospital_name: params[1] }] };
        }
        if (sql.startsWith('INSERT INTO donors')) {
          return { rows: [{ id: 91 }] };
        }
        if (sql.startsWith('INSERT INTO inventory')) {
          return { rows: [{ id: 101 }] };
        }
        if (sql.startsWith('INSERT INTO blood_requests')) {
          return { rows: [{ id: 111 }] };
        }
        return { rows: [] };
      },
      release() {},
    }));

    const staffDemo = await apiFetch(srv.baseUrl, '/api/auth/demo', {
      method: 'POST',
      body: { role: 'blood_bank_staff' },
    });
    assert.equal(staffDemo.status, 200);
    assert.ok(staffDemo.body.token);
    assert.match(staffDemo.body.user.email, /^demo-blood_bank_staff-[0-9a-f]{16}@bloodbridge\.demo$/);
    assert.equal(staffDemo.body.user.blood_bank_id, 71);
    assert.ok(inserted.some((s) => s.includes('INSERT INTO inventory')));
    assert.ok(inserted.some((s) => s.includes('INSERT INTO blood_requests')));

    const hospDemo = await apiFetch(srv.baseUrl, '/api/auth/demo', {
      method: 'POST',
      body: { role: 'hospital_admin' },
    });
    assert.equal(hospDemo.status, 200);
    assert.equal(hospDemo.body.user.hospital_id, 81);
    assert.ok(inserted.some((s) => s.includes('INSERT INTO dispatch_logs')));

    const donorDemo = await apiFetch(srv.baseUrl, '/api/auth/demo', {
      method: 'POST',
      body: { role: 'donor' },
    });
    assert.equal(donorDemo.status, 200);
    assert.equal(donorDemo.body.user.donor_id, 91);
    assert.ok(inserted.some((s) => s.includes('INSERT INTO donations')));

    const prevFlag = process.env.ENABLE_DEMO_SANDBOX;
    try {
      process.env.ENABLE_DEMO_SANDBOX = 'false';
      const disabledRes = await apiFetch(srv.baseUrl, '/api/auth/demo', {
        method: 'POST',
        body: { role: 'donor' },
      });
      assert.equal(disabledRes.status, 403);
    } finally {
      if (prevFlag === undefined) delete process.env.ENABLE_DEMO_SANDBOX;
      else process.env.ENABLE_DEMO_SANDBOX = prevFlag;
    }
  });

  it('removes F4/F5 routes, enforces donor RBAC, cross-bank staff_notes isolation, age/date validation, screening & timed deferral', async () => {
    const donorToken = makeToken({ id: 101, role: 'donor' });
    const otherDonorToken = makeToken({ id: 202, role: 'donor' });
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });
    const foreignStaffToken = makeToken({ id: 505, role: 'blood_bank_staff' });

    const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    let donorStatus = 'eligible';
    let donorDeferralUntil = null;
    let staffNotesBankId = 12;

    queryMock = mock.method(pool, 'query', async (sql, params) => {
      if (sql.includes('SELECT id FROM blood_banks WHERE user_id')) {
        return { rows: [{ id: params[0] === 404 ? 12 : 99 }] };
      }
      if (sql.includes('WHERE LOWER(u.email) = LOWER($1) OR u.abha_id = $1')) {
        return {
          rows: [{
            id: 5,
            full_name: 'Alice Donor',
            blood_type: 'O+',
            status: 'eligible',
            last_donation_date: null,
            next_eligible_date: null,
            abha_id: '12-3456-7890-1234',
          }],
        };
      }
      if (sql.includes('SELECT * FROM donors WHERE user_id = $1')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            status: donorStatus,
            deferral_until: donorDeferralUntil,
          }],
        };
      }
      if (sql.includes('UPDATE donors') && sql.includes('screening_answers')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            status: sql.includes("status = 'deferred'") ? 'deferred' : donorStatus,
            screening_passed: params[2] === true,
            deferral_until: sql.includes("status = 'deferred'") ? params[2] : null,
            staff_notes: 'SECRET STAFF NOTE',
            staff_rating: 5,
          }],
        };
      }
      if (sql.includes('UPDATE donors') && sql.includes("SET status = 'deferred'")) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            status: 'deferred',
            deferral_reason: params[1],
            deferral_until: params[2],
            staff_rating: 4,
          }],
        };
      }
      if (sql.includes('UPDATE donors') && sql.includes("SET status = 'eligible'")) {
        donorStatus = 'eligible';
        donorDeferralUntil = null;
        return { rows: [] };
      }
      if (sql.includes('FROM donors WHERE id = $1')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            status: donorStatus,
            deferral_until: donorDeferralUntil,
            deferral_reason: donorStatus === 'deferred' ? 'Temp' : null,
            last_donation_date: null,
            screening_passed: true,
          }],
        };
      }
      if (sql.includes('FROM donors d') && sql.includes('WHERE d.user_id = $1')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            staff_notes: 'SECRET STAFF NOTE',
            staff_rating: 5,
          }],
        };
      }
      if (sql.includes('FROM donors d') && sql.includes('WHERE d.id = $1')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            gender: 'female',
            total_donations: 2,
            staff_notes: 'SECRET STAFF NOTE',
            staff_notes_bank_id: staffNotesBankId,
            staff_rating: 5,
            full_name: 'Alice Donor',
            screening_passed: true,
          }],
        };
      }
      if (sql.includes('FROM donations d')) {
        return {
          rows: [{
            id: 9,
            blood_type: 'O+',
            component_type: 'PRBC',
            units: 1,
            donation_type: 'voluntary',
            donation_date: '2026-01-01',
            hemoglobin_reading: 13.5,
            blood_bank_name: 'Metro Clinical Blood Centre',
            staff_notes: 'SECRET DONATION NOTE',
          }],
        };
      }
      return { rows: [] };
    });

    // F4/F5 routes removed -> 404
    const rateRes = await apiFetch(srv.baseUrl, '/api/donors/5/rating', {
      method: 'PATCH',
      token: staffToken,
      body: { rating: 5 },
    });
    assert.equal(rateRes.status, 404);

    const visitsGet = await apiFetch(srv.baseUrl, '/api/donors/5/visits', { token: donorToken });
    assert.equal(visitsGet.status, 404);

    const visitsPost = await apiFetch(srv.baseUrl, '/api/donors/5/visits', {
      method: 'POST',
      token: hospitalToken,
      body: { doctor_name: 'Dr. Rao' },
    });
    assert.equal(visitsPost.status, 404);

    // Rollover DOB and underage donor rejected with 400
    const badDob = await apiFetch(srv.baseUrl, '/api/donors', {
      method: 'POST',
      token: donorToken,
      body: { blood_type: 'O+', gender: 'Female', date_of_birth: '2020-02-31' },
    });
    assert.equal(badDob.status, 400);

    const underAge = await apiFetch(srv.baseUrl, '/api/donors', {
      method: 'POST',
      token: donorToken,
      body: { blood_type: 'O+', gender: 'Female', date_of_birth: '2020-01-01' },
    });
    assert.equal(underAge.status, 400);

    // Lookup returns clinical subset only
    const lookupRes = await apiFetch(srv.baseUrl, '/api/donors/lookup?q=12-3456-7890-1234', {
      token: hospitalToken,
    });
    assert.equal(lookupRes.status, 200);
    assert.equal(lookupRes.body.donor.blood_type, 'O+');
    assert.equal(lookupRes.body.donor.staff_notes, undefined);

    // hospital_admin blocked from /api/donors/:id
    const hospDonorGet = await apiFetch(srv.baseUrl, '/api/donors/5', { token: hospitalToken });
    assert.equal(hospDonorGet.status, 403);

    // Other donor blocked (IDOR)
    const idorRes = await apiFetch(srv.baseUrl, '/api/donors/5', { token: otherDonorToken });
    assert.equal(idorRes.status, 403);

    // Health passport has milestones starting at 1, blood_bank_name, component_type, and NO staff_rating / doctor_visits / staff_notes
    const hpDonor = await apiFetch(srv.baseUrl, '/api/donors/5/health-passport', {
      token: donorToken,
    });
    assert.equal(hpDonor.status, 200);
    assert.equal(hpDonor.body.donor.staff_rating, undefined);
    assert.equal(hpDonor.body.doctor_visits, undefined);
    assert.equal(hpDonor.body.donations[0].staff_notes, undefined);
    assert.equal(hpDonor.body.donations[0].blood_bank_name, 'Metro Clinical Blood Centre');
    assert.equal(hpDonor.body.donations[0].component_type, 'PRBC');
    assert.equal(hpDonor.body.milestones.earned[0].threshold, 1);
    assert.equal(hpDonor.body.milestones.earned[0].label, 'First Drop');
    assert.equal(hpDonor.body.milestones.next.threshold, 3);
    assert.equal(hpDonor.body.milestones.next.remaining, 1);

    // Owning staff gets staff_notes (no staff_rating); foreign bank staff gets staff_notes stripped
    const staffDonor = await apiFetch(srv.baseUrl, '/api/donors/5', { token: staffToken });
    assert.equal(staffDonor.status, 200);
    assert.equal(staffDonor.body.donor.staff_notes, 'SECRET STAFF NOTE');
    assert.equal(staffDonor.body.donor.staff_rating, undefined);

    const foreignStaffDonor = await apiFetch(srv.baseUrl, '/api/donors/5', {
      token: foreignStaffToken,
    });
    assert.equal(foreignStaffDonor.status, 200);
    assert.equal(foreignStaffDonor.body.donor.staff_notes, undefined);

    // Screening quiz: contraindication auto-defers +14d
    const failScreen = await apiFetch(srv.baseUrl, '/api/donors/me/screening', {
      method: 'POST',
      token: donorToken,
      body: {
        answers: {
          weightOk: true,
          recentFeverOrInfection: true,
          recentSurgeryOrTattoo: false,
          onAntibioticsOrMeds: false,
          feelWellToday: true,
        },
      },
    });
    assert.equal(failScreen.status, 200);
    assert.equal(failScreen.body.screening_passed, false);
    assert.equal(failScreen.body.deferred, true);
    assert.equal(failScreen.body.donor.status, 'deferred');

    // Timed deferral & auto-unlock in eligibility
    const deferRes = await apiFetch(srv.baseUrl, '/api/donors/5/defer', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Recent travel', deferral_days: 14 },
    });
    assert.equal(deferRes.status, 200);
    assert.ok(deferRes.body.donor.deferral_until);

    donorStatus = 'deferred';
    donorDeferralUntil = yesterdayStr;
    const eligRes = await apiFetch(srv.baseUrl, '/api/donors/5/eligibility', { token: donorToken });
    assert.equal(eligRes.status, 200);
    assert.equal(eligRes.body.eligible, true);
  });

  it('enforces donation rules: mandatory Hb, units=1, component shelf life, TTI quarantine, backdate safeguard & bank scoping', async () => {
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });
    const recentDonation = new Date();
    recentDonation.setUTCDate(recentDonation.getUTCDate() - 10);

    let donorRow = {
      id: 5,
      user_id: 101,
      blood_type: 'O+',
      status: 'eligible',
      gender: 'male',
      last_donation_date: null,
    };
    const seenSql = [];

    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql, params) {
        seenSql.push({ sql, params });
        if (sql.includes('FROM donors') && sql.includes('FOR UPDATE')) {
          return { rows: [donorRow] };
        }
        if (sql.includes('FROM blood_banks WHERE user_id')) {
          return { rows: [{ id: 12 }] };
        }
        if (sql.startsWith('INSERT INTO donations')) {
          return {
            rows: [{
              id: 88,
              blood_type: 'O+',
              component_type: params[3],
              units: params[4],
              tti_status: params[8],
            }],
          };
        }
        if (sql.startsWith('INSERT INTO inventory')) {
          return {
            rows: [{
              id: 99,
              component_type: params[3],
              units_available: 1,
              status: params[8],
              tti_status: params[9],
            }],
          };
        }
        return { rows: [] };
      },
      release() {},
    }));
    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT id FROM blood_banks WHERE user_id')) {
        return { rows: [{ id: 12 }] };
      }
      if (sql.includes('FROM donations d')) {
        assert.ok(sql.includes('d.blood_bank_id ='));
        assert.ok(sql.includes('bb.name AS blood_bank_name'));
        return {
          rows: [{
            id: 88,
            blood_bank_id: 12,
            blood_bank_name: 'Metro Bank',
            component_type: 'PRBC',
          }],
        };
      }
      return { rows: [] };
    });

    // Missing hemoglobin -> 400
    const missingHb = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5 },
    });
    assert.equal(missingHb.status, 400);

    // hb = 0 -> 400
    const zeroHb = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, hemoglobin_reading: 0 },
    });
    assert.equal(zeroHb.status, 400);

    // units > 1 -> 400 ("Single collection yields 1 unit per sitting.")
    const multiUnits = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 2, hemoglobin_reading: 13.5 },
    });
    assert.equal(multiUnits.status, 400);
    assert.match(multiUnits.body.error, /1 unit per sitting/i);

    // Rollover donation_date -> 400
    const badDate = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, hemoglobin_reading: 13.5, donation_date: '2020-02-31' },
    });
    assert.equal(badDate.status, 400);

    // Already-expired backdated Platelets (5d shelf life) -> 400
    const oldPlatelets = new Date();
    oldPlatelets.setUTCDate(oldPlatelets.getUTCDate() - 10);
    const expiredCollection = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: {
        donor_id: 5,
        component_type: 'Platelets',
        hemoglobin_reading: 13.5,
        donation_date: oldPlatelets.toISOString().slice(0, 10),
      },
    });
    assert.equal(expiredCollection.status, 400);

    // Cooldown enforced
    donorRow = { ...donorRow, last_donation_date: recentDonation.toISOString().slice(0, 10) };
    const cooldownRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, hemoglobin_reading: 13.5 },
    });
    assert.equal(cooldownRes.status, 400);
    assert.match(cooldownRes.body.error, /cooldown/i);

    // Valid PRBC donation defaults to quarantine + pending TTI
    donorRow = { ...donorRow, last_donation_date: null };
    const okRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, component_type: 'PRBC', hemoglobin_reading: 13.5 },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.donation.component_type, 'PRBC');
    assert.equal(okRes.body.inventory.status, 'quarantine');
    assert.equal(okRes.body.inventory.tti_status, 'pending');
    assert.ok(seenSql.some((s) => s.sql.includes('FOR UPDATE')));

    // Backdated donation does NOT overwrite newer last_donation_date
    const newerDate = new Date();
    newerDate.setUTCDate(newerDate.getUTCDate() - 2);
    const olderDate = new Date();
    olderDate.setUTCDate(olderDate.getUTCDate() - 70);
    donorRow = { ...donorRow, last_donation_date: newerDate.toISOString().slice(0, 10) };
    const backdateRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: {
        donor_id: 5,
        component_type: 'FFP',
        hemoglobin_reading: 14.0,
        donation_date: olderDate.toISOString().slice(0, 10),
        tti_cleared: true,
      },
    });
    assert.equal(backdateRes.status, 201);
    const lastDonorUpdate = seenSql.filter((s) => s.sql.startsWith('UPDATE donors')).pop();
    assert.equal(lastDonorUpdate.params[1], false); // shouldAdvanceDates === false

    // GET /api/donations scopes to blood bank and joins blood_bank_name
    const listDonations = await apiFetch(srv.baseUrl, '/api/donations', { token: staffToken });
    assert.equal(listDonations.status, 200);
    assert.equal(listDonations.body.donations[0].blood_bank_name, 'Metro Bank');
  });

  it('handles TTI release/reactive, inventory discard, low-stock alerts, and hospital by_bank availability', async () => {
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    let capturedAvailabilitySql = '';

    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('FROM blood_banks WHERE user_id')) {
        return { rows: [{ id: 12 }] };
      }
      if (sql.includes('FROM blood_banks WHERE id = $1')) {
        return { rows: [{ user_id: 404, name: 'Metro Bank' }] };
      }
      if (sql.includes('COALESCE(SUM(units_available), 0)')) {
        return { rows: [{ total_units: '1' }] };
      }
      if (sql.includes('FROM inventory') && sql.includes('GROUP BY blood_type')) {
        capturedAvailabilitySql = sql;
        return { rows: [{ blood_type: 'O+', component_type: 'PRBC', units_available: '3' }] };
      }
      if (sql.includes('GROUP BY bb.id')) {
        return {
          rows: [{
            blood_bank_id: 12,
            blood_bank_name: 'Metro Bank',
            blood_type: 'O+',
            component_type: 'PRBC',
            units_available: '3',
          }],
        };
      }
      return { rows: [] };
    });

    const staffAvail = await apiFetch(srv.baseUrl, '/api/inventory/availability', {
      token: staffToken,
    });
    assert.equal(staffAvail.status, 200);
    assert.ok(capturedAvailabilitySql.includes("status = 'available'"));
    assert.ok(capturedAvailabilitySql.includes("tti_status = 'cleared'"));
    assert.ok(capturedAvailabilitySql.includes('expiry_date > CURRENT_DATE'));
    assert.ok(capturedAvailabilitySql.includes('blood_bank_id = $1'));

    const hospAvail = await apiFetch(srv.baseUrl, '/api/inventory/availability', {
      token: hospitalToken,
    });
    assert.equal(hospAvail.status, 200);
    assert.ok(Array.isArray(hospAvail.body.availability));
    assert.ok(Array.isArray(hospAvail.body.by_bank));
    assert.equal(hospAvail.body.by_bank[0].blood_bank_name, 'Metro Bank');

    let invRow = {
      id: 3,
      blood_bank_id: 12,
      blood_type: 'O+',
      status: 'quarantine',
      tti_status: 'pending',
      units_available: 1,
      units_reserved: 0,
      units_total: 1,
    };
    const wastageInserts = [];
    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql, params) {
        if (sql.includes('FROM inventory WHERE id = $1 FOR UPDATE')) {
          return { rows: [invRow] };
        }
        if (sql.startsWith('UPDATE inventory') && sql.includes("tti_status = 'cleared'")) {
          return { rows: [{ ...invRow, status: 'available', tti_status: 'cleared' }] };
        }
        if (sql.startsWith('UPDATE inventory') && sql.includes("tti_status = 'reactive'")) {
          return { rows: [{ ...invRow, status: 'discarded', tti_status: 'reactive', units_available: 0 }] };
        }
        if (sql.startsWith('UPDATE inventory') && sql.includes("status = 'discarded'")) {
          return { rows: [{ ...invRow, status: 'discarded', units_available: 0 }] };
        }
        if (sql.startsWith('INSERT INTO inventory_wastage_log')) {
          wastageInserts.push(params);
        }
        return { rows: [] };
      },
      release() {},
    }));

    // TTI cleared moves quarantine -> available
    const ttiClear = await apiFetch(srv.baseUrl, '/api/inventory/3/tti', {
      method: 'PATCH',
      token: staffToken,
      body: { result: 'cleared' },
    });
    assert.equal(ttiClear.status, 200);
    assert.equal(ttiClear.body.item.status, 'available');

    // TTI reactive moves quarantine -> discarded + logs wastage
    const ttiReactive = await apiFetch(srv.baseUrl, '/api/inventory/3/tti', {
      method: 'PATCH',
      token: staffToken,
      body: { result: 'reactive', notes: 'HIV reactive' },
    });
    assert.equal(ttiReactive.status, 200);
    assert.equal(ttiReactive.body.item.status, 'discarded');
    assert.equal(wastageInserts.length, 1);

    // Cross-bank discard -> 403
    invRow = { ...invRow, blood_bank_id: 99, status: 'available' };
    const crossBank = await apiFetch(srv.baseUrl, '/api/inventory/3/discard', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Damaged seal' },
    });
    assert.equal(crossBank.status, 403);

    // Same bank available -> discarded (not expired!)
    invRow = { ...invRow, blood_bank_id: 12, status: 'available', units_available: 1 };
    const discardOk = await apiFetch(srv.baseUrl, '/api/inventory/3/discard', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Damaged seal' },
    });
    assert.equal(discardOk.status, 200);
    assert.equal(discardOk.body.item.status, 'discarded');

    // Already dispatched -> 409
    invRow = { ...invRow, status: 'dispatched', units_available: 0 };
    const alreadyDispatched = await apiFetch(srv.baseUrl, '/api/inventory/3/discard', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Damaged seal' },
    });
    assert.equal(alreadyDispatched.status, 409);
  });

  it('supports cross-match reserve/release, overdue SLA block, reservation-first FIFO fulfill, cancel partial, and dispatch logs', async () => {
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });

    let reqStatus = 'pending';
    let fulfilledCount = 0;
    let requiredBy = new Date(Date.now() + 86400000).toISOString();
    const txOps = [];

    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT id, hospital_name FROM hospitals WHERE user_id')) {
        return { rows: [{ id: 15, hospital_name: 'City Hospital' }] };
      }
      if (sql.includes('SELECT id FROM hospitals WHERE user_id')) {
        return { rows: [{ id: 15 }] };
      }
      if (sql.includes('FROM blood_requests WHERE hospital_id')) {
        return { rows: [{ id: 70, blood_group: 'O+', component_type: 'PRBC', units_required: 2 }] };
      }
      if (sql.includes('SELECT id, hospital_id FROM blood_requests WHERE id')) {
        return { rows: [{ id: 70, hospital_id: 15 }] };
      }
      if (sql.includes('FROM dispatch_logs dl')) {
        return { rows: [{ id: 901, request_id: 70, blood_bank_name: 'Metro Bank', units_dispatched: 2 }] };
      }
      if (sql.includes('FROM inventory_reservations ir')) {
        return { rows: [] };
      }
      if (sql.includes('SELECT u.id FROM users u JOIN hospitals')) {
        return { rows: [{ id: 303 }] };
      }
      if (sql.includes('INSERT INTO notifications')) {
        throw new Error('Transient notification write error');
      }
      return { rows: [] };
    });

    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql, params) {
        txOps.push(sql);
        if (sql.includes('FROM blood_banks WHERE user_id')) {
          return { rows: [{ id: 12 }] };
        }
        if (sql.includes('FROM hospitals WHERE user_id')) {
          return { rows: [{ id: 15 }] };
        }
        if (sql.includes('FROM blood_requests WHERE id = $1 FOR UPDATE')) {
          return {
            rows: [{
              id: 70,
              hospital_id: 15,
              blood_group: 'O+',
              component_type: 'PRBC',
              units_required: 2,
              units_fulfilled: fulfilledCount,
              required_by: requiredBy,
              status: reqStatus,
            }],
          };
        }
        if (sql.includes('COALESCE(SUM(units_reserved), 0) AS total_reserved')) {
          return { rows: [{ total_reserved: '0' }] };
        }
        if (sql.includes('FROM inventory_reservations ir') && sql.includes('FOR UPDATE')) {
          return {
            rows: [{
              reservation_id: 601,
              inventory_id: 501,
              units_reserved: 1,
              inv_available: 2,
              inv_reserved: 1,
            }],
          };
        }
        if (sql.includes('FROM inventory_reservations') && sql.includes('WHERE id = $1 AND request_id = $2')) {
          return {
            rows: [{
              id: 601,
              request_id: 70,
              inventory_id: 501,
              blood_bank_id: 12,
              units_reserved: 1,
              crossmatch_status: 'compatible',
            }],
          };
        }
        if (sql.includes('FROM inventory_reservations') && sql.includes('WHERE request_id = $1 AND crossmatch_status')) {
          return { rows: [{ id: 601, inventory_id: 501, units_reserved: 1 }] };
        }
        if (/\bFROM inventory\b/.test(sql) && sql.includes('FOR UPDATE')) {
          assert.ok(sql.includes('expiry_date > CURRENT_DATE'));
          assert.ok(sql.includes('ORDER BY expiry_date ASC, collection_date ASC'));
          return { rows: [{ id: 501, units_available: 2, units_reserved: 1 }] };
        }
        if (sql.startsWith('INSERT INTO inventory_reservations')) {
          return { rows: [{ id: 601, request_id: params[0], units_reserved: params[3], crossmatch_status: 'compatible' }] };
        }
        if (sql.startsWith('UPDATE inventory_reservations') && sql.includes('RETURNING *')) {
          return { rows: [{ id: 601, crossmatch_status: 'released' }] };
        }
        if (sql.startsWith('UPDATE blood_requests')) {
          if (params.length === 1) {
            return { rows: [{ id: 70, status: 'cancelled' }] };
          }
          return { rows: [{ id: 70, units_fulfilled: params[0], status: params[1] }] };
        }
        return { rows: [] };
      },
      release() {},
    }));

    // Past required_by rejected
    const pastReq = await apiFetch(srv.baseUrl, '/api/requests', {
      method: 'POST',
      token: hospitalToken,
      body: {
        patient_name: 'Jane',
        urgency: 'urgent',
        required_by: '2020-01-01T00:00:00.000Z',
        requests: [{ blood_group: 'O+', component_type: 'PRBC', units_required: 1 }],
      },
    });
    assert.equal(pastReq.status, 400);

    // Reserve cross-match units -> 201
    const reserveRes = await apiFetch(srv.baseUrl, '/api/requests/70/reserve', {
      method: 'PATCH',
      token: staffToken,
      body: { units: 1, crossmatch_notes: 'Compatible' },
    });
    assert.equal(reserveRes.status, 201);
    assert.equal(reserveRes.body.units_reserved, 1);

    // Release reservation -> 200
    const releaseRes = await apiFetch(srv.baseUrl, '/api/requests/70/reserve/601', {
      method: 'DELETE',
      token: staffToken,
    });
    assert.equal(releaseRes.status, 200);
    assert.equal(releaseRes.body.reservation.crossmatch_status, 'released');

    // Overdue request fulfill blocked -> 409 "Request deadline has passed"
    requiredBy = '2020-01-01T00:00:00.000Z';
    const overdueFulfill = await apiFetch(srv.baseUrl, '/api/requests/70/fulfill', {
      method: 'PATCH',
      token: staffToken,
      body: { units_provided: 2 },
    });
    assert.equal(overdueFulfill.status, 409);
    assert.equal(overdueFulfill.body.error, 'Request deadline has passed');

    // Valid fulfill consumes reservation + available FIFO and succeeds even if post-commit notification fails
    txOps.length = 0;
    requiredBy = new Date(Date.now() + 86400000).toISOString();
    const fulfillRes = await apiFetch(srv.baseUrl, '/api/requests/70/fulfill', {
      method: 'PATCH',
      token: staffToken,
      body: { units_provided: 2 },
    });
    assert.equal(fulfillRes.status, 200);
    assert.equal(fulfillRes.body.dispatched_units, 2);
    assert.equal(fulfillRes.body.request.status, 'fulfilled');
    assert.equal(txOps.includes('ROLLBACK'), false);

    // GET dispatches (A5)
    const dispRes = await apiFetch(srv.baseUrl, '/api/requests/70/dispatches', {
      token: hospitalToken,
    });
    assert.equal(dispRes.status, 200);
    assert.equal(dispRes.body.dispatches[0].blood_bank_name, 'Metro Bank');

    // Cancel allowed on partially_fulfilled (releases reservations), rejected on fulfilled (409)
    reqStatus = 'partially_fulfilled';
    fulfilledCount = 1;
    const cancelPartial = await apiFetch(srv.baseUrl, '/api/requests/70/cancel', {
      method: 'PATCH',
      token: hospitalToken,
    });
    assert.equal(cancelPartial.status, 200);
    assert.equal(cancelPartial.body.request.status, 'cancelled');

    reqStatus = 'fulfilled';
    fulfilledCount = 2;
    const cancelFulfilled = await apiFetch(srv.baseUrl, '/api/requests/70/cancel', {
      method: 'PATCH',
      token: hospitalToken,
    });
    assert.equal(cancelFulfilled.status, 409);
  });
});
