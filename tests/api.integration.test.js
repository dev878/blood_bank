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

  it('supports login via identifier or email and enriches /api/auth/me', async () => {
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

    const loginRes = await apiFetch(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '12-3456-7890-1234', password: 'secret123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.token);
    assert.equal(loginRes.body.user.password_hash, undefined);

    const meRes = await apiFetch(srv.baseUrl, '/api/auth/me', { token: loginRes.body.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.abha_id, '12-3456-7890-1234');
    assert.equal(meRes.body.user.donor_id, 4);
  });

  it('enforces donor RBAC, lookup sanitization, staff_notes stripping, and rating restriction', async () => {
    const donorToken = makeToken({ id: 101, role: 'donor' });
    const otherDonorToken = makeToken({ id: 202, role: 'donor' });
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });

    queryMock = mock.method(pool, 'query', async (sql) => {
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
      if (sql.includes('FROM donors d') && sql.includes('WHERE d.user_id = $1')) {
        return {
          rows: [{
            id: 5,
            user_id: 101,
            blood_type: 'O+',
            staff_notes: 'SECRET STAFF NOTE',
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
            full_name: 'Alice Donor',
          }],
        };
      }
      if (sql.includes('FROM donations')) {
        return {
          rows: [{
            id: 9,
            blood_type: 'O+',
            units: 1,
            donation_type: 'voluntary',
            donation_date: '2026-01-01',
            hemoglobin_reading: 13.5,
            staff_notes: 'SECRET DONATION NOTE',
          }],
        };
      }
      if (sql.includes('FROM doctor_visits')) {
        assert.ok(sql.includes('h.hospital_name'));
        assert.equal(sql.includes('h.name '), false);
        return { rows: [] };
      }
      return { rows: [] };
    });

    // Lookup returns clinical subset only
    const lookupRes = await apiFetch(srv.baseUrl, '/api/donors/lookup?q=12-3456-7890-1234', {
      token: hospitalToken,
    });
    assert.equal(lookupRes.status, 200);
    assert.equal(lookupRes.body.donor.blood_type, 'O+');
    assert.equal(lookupRes.body.donor.address, undefined);
    assert.equal(lookupRes.body.donor.phone, undefined);
    assert.equal(lookupRes.body.donor.date_of_birth, undefined);
    assert.equal(lookupRes.body.donor.staff_notes, undefined);

    // hospital_admin blocked from /api/donors/:id and /api/donors/:id/rating
    const hospDonorGet = await apiFetch(srv.baseUrl, '/api/donors/5', { token: hospitalToken });
    assert.equal(hospDonorGet.status, 403);

    const hospRate = await apiFetch(srv.baseUrl, '/api/donors/5/rating', {
      method: 'PATCH',
      token: hospitalToken,
      body: { rating: 5 },
    });
    assert.equal(hospRate.status, 403);

    // Other donor blocked (IDOR)
    const idorRes = await apiFetch(srv.baseUrl, '/api/donors/5', { token: otherDonorToken });
    assert.equal(idorRes.status, 403);

    // Owner donor gets /me and health-passport WITHOUT staff_notes
    const meRes = await apiFetch(srv.baseUrl, '/api/donors/me', { token: donorToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.donor.staff_notes, undefined);

    const hpDonor = await apiFetch(srv.baseUrl, '/api/donors/5/health-passport', {
      token: donorToken,
    });
    assert.equal(hpDonor.status, 200);
    assert.equal(hpDonor.body.donations[0].staff_notes, undefined);

    // Staff gets /api/donors/:id WITH staff_notes
    const staffDonor = await apiFetch(srv.baseUrl, '/api/donors/5', { token: staffToken });
    assert.equal(staffDonor.status, 200);
    assert.equal(staffDonor.body.donor.staff_notes, 'SECRET STAFF NOTE');
  });

  it('validates donation recording: rejects hb=0, cooldown violation, future date, and uses FOR UPDATE', async () => {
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
      async query(sql) {
        seenSql.push(sql);
        if (sql.includes('FROM donors') && sql.includes('FOR UPDATE')) {
          return { rows: [donorRow] };
        }
        if (sql.includes('FROM blood_banks WHERE user_id')) {
          return { rows: [{ id: 12 }] };
        }
        if (sql.startsWith('INSERT INTO donations')) {
          return { rows: [{ id: 88, blood_type: 'O+', units: 1 }] };
        }
        if (sql.startsWith('INSERT INTO inventory')) {
          return { rows: [{ id: 99, units_available: 1, status: 'available' }] };
        }
        return { rows: [] };
      },
      release() {},
    }));
    queryMock = mock.method(pool, 'query', async () => ({ rows: [] }));

    // hb = 0 must be rejected (not skipped by falsy check!)
    const zeroHb = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 1, hemoglobin_reading: 0 },
    });
    assert.equal(zeroHb.status, 400);

    // Future date rejected
    const futureRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 1, donation_date: '2099-01-01' },
    });
    assert.equal(futureRes.status, 400);

    // Units > 5 rejected
    const tooManyUnits = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 6, hemoglobin_reading: 13.5 },
    });
    assert.equal(tooManyUnits.status, 400);

    // Cooldown enforced
    donorRow = { ...donorRow, last_donation_date: recentDonation.toISOString().slice(0, 10) };
    const cooldownRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 1, hemoglobin_reading: 13.5 },
    });
    assert.equal(cooldownRes.status, 400);
    assert.match(cooldownRes.body.error, /cooldown/i);

    // Valid donation succeeds and returns { donation, inventory }
    donorRow = { ...donorRow, last_donation_date: null };
    const okRes = await apiFetch(srv.baseUrl, '/api/donations', {
      method: 'POST',
      token: staffToken,
      body: { donor_id: 5, units: 1, hemoglobin_reading: 13.5 },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.donation.id, 88);
    assert.equal(okRes.body.inventory.id, 99);
    assert.ok(seenSql.some((s) => s.includes('FOR UPDATE')));
  });

  it('enforces inventory cross-bank isolation, discard 409 state guard, and availability expiry filter', async () => {
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });
    let capturedAvailabilitySql = '';

    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('FROM blood_banks WHERE user_id')) {
        return { rows: [{ id: 12 }] };
      }
      if (sql.includes('FROM inventory') && sql.includes('GROUP BY blood_type')) {
        capturedAvailabilitySql = sql;
        return { rows: [{ blood_type: 'O+', units_available: '3' }] };
      }
      return { rows: [] };
    });

    const availRes = await apiFetch(srv.baseUrl, '/api/inventory/availability', {
      token: staffToken,
    });
    assert.equal(availRes.status, 200);
    assert.ok(capturedAvailabilitySql.includes("status = 'available'"));
    assert.ok(capturedAvailabilitySql.includes('units_available > 0'));
    assert.ok(capturedAvailabilitySql.includes('expiry_date > CURRENT_DATE'));
    assert.ok(capturedAvailabilitySql.includes('blood_bank_id = $1'));

    let invRow = { id: 3, blood_bank_id: 99, status: 'available', units_available: 1 };
    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql) {
        if (sql.includes('FROM inventory WHERE id = $1 FOR UPDATE')) {
          return { rows: [invRow] };
        }
        if (sql.startsWith('UPDATE inventory')) {
          return { rows: [{ ...invRow, status: 'expired', units_available: 0 }] };
        }
        return { rows: [] };
      },
      release() {},
    }));

    // Cross-bank discard -> 403
    const crossBank = await apiFetch(srv.baseUrl, '/api/inventory/3/discard', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Damaged seal' },
    });
    assert.equal(crossBank.status, 403);

    // Same bank but already dispatched -> 409
    invRow = { id: 3, blood_bank_id: 12, status: 'dispatched', units_available: 0 };
    const alreadyDispatched = await apiFetch(srv.baseUrl, '/api/inventory/3/discard', {
      method: 'PATCH',
      token: staffToken,
      body: { reason: 'Damaged seal' },
    });
    assert.equal(alreadyDispatched.status, 409);
  });

  it('validates blood requests, FIFO fulfillment locking, post-commit notification, and cancel rules', async () => {
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });

    let reqStatus = 'pending';
    let fulfilledCount = 0;
    const txOps = [];

    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('SELECT id, hospital_name FROM hospitals WHERE user_id')) {
        return { rows: [{ id: 15, hospital_name: 'City Hospital' }] };
      }
      if (sql.includes('SELECT id FROM hospitals WHERE user_id')) {
        return { rows: [{ id: 15 }] };
      }
      if (sql.includes('FROM blood_requests WHERE hospital_id')) {
        return { rows: [{ id: 70, blood_group: 'O+', units_required: 2 }] };
      }
      if (sql.includes('SELECT u.id FROM users u JOIN hospitals')) {
        return { rows: [{ id: 303 }] };
      }
      if (sql.includes('INSERT INTO notifications')) {
        // Verify notification failure after commit does NOT break fulfill response!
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
              units_required: 2,
              units_fulfilled: fulfilledCount,
              status: reqStatus,
            }],
          };
        }
        if (sql.includes('FROM inventory') && sql.includes('FOR UPDATE')) {
          assert.ok(sql.includes('expiry_date > CURRENT_DATE'));
          assert.ok(sql.includes('ORDER BY expiry_date ASC, collection_date ASC'));
          return { rows: [{ id: 501, units_available: 3 }] };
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
        requests: [{ blood_group: 'O+', units_required: 1 }],
      },
    });
    assert.equal(pastReq.status, 400);

    // Aggregated blood_group > 50 rejected
    const over50 = await apiFetch(srv.baseUrl, '/api/requests', {
      method: 'POST',
      token: hospitalToken,
      body: {
        patient_name: 'Jane',
        urgency: 'routine',
        required_by: new Date(Date.now() + 86400000).toISOString(),
        requests: [
          { blood_group: 'O+', units_required: 30 },
          { blood_group: 'O+', units_required: 25 },
        ],
      },
    });
    assert.equal(over50.status, 400);

    // my-requests returns { requests, count }
    const myReqs = await apiFetch(srv.baseUrl, '/api/requests/my-requests', {
      token: hospitalToken,
    });
    assert.equal(myReqs.status, 200);
    assert.equal(myReqs.body.count, 1);
    assert.equal(myReqs.body.requests.length, 1);

    // Fulfill succeeds even if post-commit notification errors, and never rolls back after COMMIT
    const fulfillRes = await apiFetch(srv.baseUrl, '/api/requests/70/fulfill', {
      method: 'PATCH',
      token: staffToken,
      body: { units_provided: 2 },
    });
    assert.equal(fulfillRes.status, 200);
    assert.equal(fulfillRes.body.dispatched_units, 2);
    assert.equal(fulfillRes.body.request.status, 'fulfilled');
    assert.equal(txOps.includes('ROLLBACK'), false);

    // Cancel rejected with 409 if already partially_fulfilled or fulfilled
    reqStatus = 'partially_fulfilled';
    fulfilledCount = 1;
    const cancelPartial = await apiFetch(srv.baseUrl, '/api/requests/70/cancel', {
      method: 'PATCH',
      token: hospitalToken,
    });
    assert.equal(cancelPartial.status, 409);

    // Cancel succeeds on pending
    reqStatus = 'pending';
    fulfilledCount = 0;
    const cancelPending = await apiFetch(srv.baseUrl, '/api/requests/70/cancel', {
      method: 'PATCH',
      token: hospitalToken,
    });
    assert.equal(cancelPending.status, 200);
    assert.equal(cancelPending.body.request.status, 'cancelled');
  });

  it('handles bank update, hospital register/me, expiring query, and doctor visits atomically', async () => {
    const staffToken = makeToken({ id: 404, role: 'blood_bank_staff' });
    const hospitalToken = makeToken({ id: 303, role: 'hospital_admin' });
    let hasHospital = false;
    let hasDonor = true;
    let expiringSql = '';

    queryMock = mock.method(pool, 'query', async (sql) => {
      if (sql.includes('UPDATE blood_banks')) {
        return { rows: [{ id: 12, name: 'Updated Bank', address: '1 Main' }] };
      }
      if (sql.includes('FROM blood_banks WHERE user_id')) {
        return { rows: [{ id: 12 }] };
      }
      if (sql.includes('INTERVAL \'7 days\'')) {
        expiringSql = sql;
        return { rows: [{ id: 1, blood_type: 'A+', units_available: 2, days_until_expiry: -1 }] };
      }
      if (sql.includes('SELECT id FROM hospitals WHERE user_id')) {
        return { rows: hasHospital ? [{ id: 15 }] : [] };
      }
      if (sql.includes('SELECT id, hospital_name FROM hospitals WHERE user_id')) {
        return { rows: hasHospital ? [{ id: 15, hospital_name: 'Metro Hospital' }] : [] };
      }
      if (sql.includes('SELECT * FROM hospitals WHERE user_id')) {
        return { rows: hasHospital ? [{ id: 15, hospital_name: 'Metro Hospital' }] : [] };
      }
      if (sql.startsWith('INSERT INTO hospitals')) {
        return { rows: [{ id: 15, hospital_name: 'Metro Hospital' }] };
      }
      if (sql.includes('SELECT id, user_id FROM donors WHERE id')) {
        return { rows: hasDonor ? [{ id: 5, user_id: 101 }] : [] };
      }
      if (sql.includes('FROM doctor_visits v')) {
        assert.ok(sql.includes('h.hospital_name'));
        return { rows: [{ id: 31, donor_id: 5, doctor_name: 'Dr. Rao', hospital_name: 'Metro Hospital' }] };
      }
      if (sql.includes('FROM prescriptions')) {
        return { rows: [{ id: 41, visit_id: 31, medicine_name: 'Iron' }] };
      }
      return { rows: [] };
    });

    connectMock = mock.method(pool, 'connect', async () => ({
      async query(sql) {
        if (sql.startsWith('INSERT INTO doctor_visits')) {
          return { rows: [{ id: 31, donor_id: 5, doctor_name: 'Dr. Rao' }] };
        }
        if (sql.startsWith('INSERT INTO prescriptions')) {
          return { rows: [{ id: 41, visit_id: 31, medicine_name: 'Iron' }] };
        }
        return { rows: [] };
      },
      release() {},
    }));

    const bankRes = await apiFetch(srv.baseUrl, '/api/auth/bank', {
      method: 'PATCH',
      token: staffToken,
      body: { name: 'Updated Bank', address: '1 Main', phone: '555-0100' },
    });
    assert.equal(bankRes.status, 200);
    assert.equal(bankRes.body.bank.name, 'Updated Bank');

    const expRes = await apiFetch(srv.baseUrl, '/api/inventory/expiring', { token: staffToken });
    assert.equal(expRes.status, 200);
    assert.equal(expRes.body.count, 1);
    assert.equal(expiringSql.includes('expiry_date > CURRENT_DATE'), false);

    // Visit without registered hospital -> 403
    const noHospVisit = await apiFetch(srv.baseUrl, '/api/donors/5/visits', {
      method: 'POST',
      token: hospitalToken,
      body: { doctor_name: 'Dr. Rao' },
    });
    assert.equal(noHospVisit.status, 403);

    // Register hospital -> 201, duplicate -> 409, GET /me -> 200
    const regHosp = await apiFetch(srv.baseUrl, '/api/hospitals/register', {
      method: 'POST',
      token: hospitalToken,
      body: { hospital_name: 'Metro Hospital', address: '1 St', city: 'NYC', state: 'NY' },
    });
    assert.equal(regHosp.status, 201);
    assert.equal(regHosp.body.hospital.hospital_name, 'Metro Hospital');

    hasHospital = true;
    const dupHosp = await apiFetch(srv.baseUrl, '/api/hospitals/register', {
      method: 'POST',
      token: hospitalToken,
      body: { hospital_name: 'Metro Hospital', address: '1 St', city: 'NYC', state: 'NY' },
    });
    assert.equal(dupHosp.status, 409);

    const meHosp = await apiFetch(srv.baseUrl, '/api/hospitals/me', { token: hospitalToken });
    assert.equal(meHosp.status, 200);
    assert.equal(meHosp.body.hospital.id, 15);

    // Visit when donor missing -> 404
    hasDonor = false;
    const missingDonorVisit = await apiFetch(srv.baseUrl, '/api/donors/5/visits', {
      method: 'POST',
      token: hospitalToken,
      body: { doctor_name: 'Dr. Rao' },
    });
    assert.equal(missingDonorVisit.status, 404);

    // Visit + prescriptions atomic -> 201, GET visits -> 200 { visits }
    hasDonor = true;
    const createVisit = await apiFetch(srv.baseUrl, '/api/donors/5/visits', {
      method: 'POST',
      token: hospitalToken,
      body: { doctor_name: 'Dr. Rao', prescriptions: [{ medicine_name: 'Iron' }] },
    });
    assert.equal(createVisit.status, 201);
    assert.equal(createVisit.body.prescriptions.length, 1);

    const listVisits = await apiFetch(srv.baseUrl, '/api/donors/5/visits', {
      token: hospitalToken,
    });
    assert.equal(listVisits.status, 200);
    assert.equal(listVisits.body.visits[0].hospital_name, 'Metro Hospital');
    assert.equal(listVisits.body.visits[0].prescriptions.length, 1);
  });
});
