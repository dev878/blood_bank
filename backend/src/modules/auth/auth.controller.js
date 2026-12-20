const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, withTransaction } = require('../../config/db');
const env = require('../../config/env');
const { resolveJwtSecret, getJwtExpiresIn } = env;
const AppError = require('../../errors/AppError');
const { isValidEmail, isValidAbhaId, VALID_ROLES } = require('../../utils/validators');

const ROLE_TAB_LABELS = {
  donor: 'Donor',
  blood_bank_staff: 'Blood Bank Staff',
  hospital_admin: 'Hospital Admin',
};

function generateDemoAbhaId() {
  const digits = Array.from(crypto.randomBytes(12), (b) => b % 10).join('');
  return `99-${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
}

function signUserToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    resolveJwtSecret(),
    { expiresIn: getJwtExpiresIn() }
  );
}

async function register(req, res, next) {
  try {
    const {
      email,
      password,
      full_name,
      role,
      phone,
      abha_id,
      blood_bank_name,
      blood_bank_address,
      license_number,
    } = req.body || {};

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const trimmedName = typeof full_name === 'string' ? full_name.trim() : '';
    const trimmedPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
    const trimmedAbha = typeof abha_id === 'string' && abha_id.trim() ? abha_id.trim() : null;

    if (!normalizedEmail || !password || !trimmedName) {
      throw AppError.badRequest('Email, password, and full_name are required.');
    }
    if (!isValidEmail(normalizedEmail)) {
      throw AppError.badRequest('Please provide a valid email address.');
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      throw AppError.badRequest('Password must be between 6 and 128 characters.');
    }

    const userRole = role || 'donor';
    if (!VALID_ROLES.includes(userRole)) {
      throw AppError.badRequest('Invalid role specified.');
    }

    if (userRole === 'donor') {
      if (!trimmedAbha) {
        throw AppError.badRequest('ABHA ID is required for donors.');
      }
      if (!isValidAbhaId(trimmedAbha)) {
        throw AppError.badRequest('Invalid ABHA ID format. Expected XX-XXXX-XXXX-XXXX.');
      }
    } else if (trimmedAbha && !isValidAbhaId(trimmedAbha)) {
      throw AppError.badRequest('Invalid ABHA ID format. Expected XX-XXXX-XXXX-XXXX.');
    }

    const existingEmail = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );
    if (existingEmail.rows.length > 0) {
      throw AppError.conflict('Email already registered.');
    }

    if (trimmedAbha) {
      const existingAbha = await pool.query(
        'SELECT id FROM users WHERE abha_id = $1',
        [trimmedAbha]
      );
      if (existingAbha.rows.length > 0) {
        throw AppError.conflict('ABHA ID already registered.');
      }
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(password, salt);

    const user = await withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO users (email, password_hash, role, full_name, phone, abha_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, email, role, full_name, phone, abha_id, created_at`,
        [normalizedEmail, password_hash, userRole, trimmedName, trimmedPhone, trimmedAbha]
      );
      const createdUser = result.rows[0];

      if (userRole === 'blood_bank_staff') {
        const bankName =
          typeof blood_bank_name === 'string' && blood_bank_name.trim()
            ? blood_bank_name.trim()
            : `${trimmedName.split(/\s+/)[0]}'s Blood Bank`;
        const bankAddress =
          typeof blood_bank_address === 'string' && blood_bank_address.trim()
            ? blood_bank_address.trim()
            : 'Pending Setup';
        const bankLicense =
          typeof license_number === 'string' && license_number.trim()
            ? license_number.trim()
            : null;

        const bankResult = await client.query(
          `INSERT INTO blood_banks (user_id, name, address, phone, license_number)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, name, address, phone, license_number`,
          [createdUser.id, bankName, bankAddress, trimmedPhone, bankLicense]
        );
        const bankRow = bankResult.rows[0];
        createdUser.blood_bank_id = bankRow?.id || null;
        createdUser.blood_bank_name = bankRow?.name || bankName;
        createdUser.blood_bank_address = bankRow?.address || bankAddress;
        createdUser.blood_bank_phone = bankRow?.phone || trimmedPhone;
        createdUser.license_number = bankRow?.license_number || bankLicense;
      }

      return createdUser;
    });

    const token = signUserToken(user);
    return res.status(201).json({ user, token });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, identifier, password, expected_role } = req.body || {};
    const rawIdentifier =
      typeof identifier === 'string' && identifier.trim()
        ? identifier.trim()
        : typeof email === 'string'
        ? email.trim()
        : '';

    if (!rawIdentifier || typeof password !== 'string' || !password) {
      throw AppError.badRequest('Email/ABHA ID and password are required.');
    }

    if (
      expected_role !== undefined &&
      expected_role !== null &&
      String(expected_role).trim() !== '' &&
      !VALID_ROLES.includes(expected_role)
    ) {
      throw AppError.badRequest('Invalid expected_role.');
    }

    const result = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, u.phone, u.abha_id,
              bb.id AS blood_bank_id, bb.name AS blood_bank_name,
              bb.address AS blood_bank_address, bb.phone AS blood_bank_phone, bb.license_number,
              h.id AS hospital_id, h.hospital_name AS hospital_name,
              d.id AS donor_id
       FROM users u
       LEFT JOIN blood_banks bb ON bb.user_id = u.id
       LEFT JOIN hospitals h ON h.user_id = u.id
       LEFT JOIN donors d ON d.user_id = u.id
       WHERE LOWER(u.email) = LOWER($1) OR u.abha_id = $1`,
      [rawIdentifier]
    );

    if (result.rows.length === 0) {
      throw AppError.unauthorized('Invalid credentials.');
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      throw AppError.unauthorized('Invalid credentials.');
    }

    if (expected_role && expected_role !== user.role) {
      const label = ROLE_TAB_LABELS[user.role] || user.role;
      return res.status(403).json({
        error: `Account is registered as '${user.role}'. Switch to the ${label} tab to sign in.`,
        actual_role: user.role,
      });
    }

    delete user.password_hash;
    const token = signUserToken(user);

    return res.status(200).json({ user, token });
  } catch (err) {
    return next(err);
  }
}

async function demoLogin(req, res, next) {
  try {
    if (!env.enableDemoSandbox) {
      throw AppError.forbidden('Demo sandbox is currently disabled.');
    }

    const { role } = req.body || {};
    if (!role || !VALID_ROLES.includes(role)) {
      throw AppError.badRequest('Valid role is required (donor, hospital_admin, blood_bank_staff).');
    }

    const hex = crypto.randomBytes(8).toString('hex'); // 16 hex chars
    const passwordHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 6);

    const demoNames = {
      donor: 'Aarav Sharma (Demo Donor)',
      blood_bank_staff: 'Dr. Kavita Rao (Demo Staff)',
      hospital_admin: 'Dr. Vikram Nair (Demo Admin)',
    };

    const user = await withTransaction(async (client) => {
      const primaryEmail = `demo-${role}-${hex}@bloodbridge.demo`;
      const primaryAbha = role === 'donor' ? generateDemoAbhaId() : null;

      const userRes = await client.query(
        `INSERT INTO users (email, password_hash, role, full_name, phone, abha_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, email, role, full_name, phone, abha_id, created_at`,
        [primaryEmail, passwordHash, role, demoNames[role], '+91-9800000001', primaryAbha]
      );
      const createdUser = userRes.rows[0];
      createdUser.blood_bank_id = null;
      createdUser.blood_bank_name = null;
      createdUser.hospital_id = null;
      createdUser.hospital_name = null;
      createdUser.donor_id = null;

      if (role === 'blood_bank_staff') {
        const bankRes = await client.query(
          `INSERT INTO blood_banks (user_id, name, address, phone, license_number, is_active)
           VALUES ($1, $2, $3, $4, $5, true)
           RETURNING id, name, address, phone, license_number`,
          [
            createdUser.id,
            'Metro Clinical Blood Centre',
            '420 Medical Plaza, Sector 18',
            '+91-9876500100',
            `BB-DEMO-${hex.slice(0, 6).toUpperCase()}`,
          ]
        );
        const bankRow = bankRes.rows[0];
        const bankId = bankRow.id;
        createdUser.blood_bank_id = bankId;
        createdUser.blood_bank_name = bankRow.name;
        createdUser.blood_bank_address = bankRow.address;
        createdUser.blood_bank_phone = bankRow.phone;
        createdUser.license_number = bankRow.license_number;

        const batchSpecs = [
          { blood_type: 'O+', component_type: 'PRBC', units: 4, status: 'available', tti_status: 'cleared', colOffset: 12, expOffset: 30 },
          { blood_type: 'A+', component_type: 'Whole Blood', units: 2, status: 'available', tti_status: 'cleared', colOffset: 31, expOffset: 4 },
          { blood_type: 'B+', component_type: 'Platelets', units: 1, status: 'available', tti_status: 'cleared', colOffset: 2, expOffset: 3 },
          { blood_type: 'O-', component_type: 'PRBC', units: 2, status: 'quarantine', tti_status: 'pending', colOffset: 0, expOffset: 42 },
        ];
        for (const batch of batchSpecs) {
          await client.query(
            `INSERT INTO inventory (
               blood_bank_id, blood_type, component_type, units_total, units_available,
               collection_date, expiry_date, status, tti_status
             )
             VALUES (
               $1, $2, $3, $4, $4,
               CURRENT_DATE - $5::int, CURRENT_DATE + $6::int, $7::inventory_status, $8
             )`,
            [
              bankId,
              batch.blood_type,
              batch.component_type,
              batch.units,
              batch.colOffset,
              batch.expOffset,
              batch.status,
              batch.tti_status,
            ]
          );
        }

        // Seed 1 sample approved donor only if not already present
        const existingSeedDonor = await client.query(
          `SELECT d.id FROM donors d JOIN users u ON d.user_id = u.id
           WHERE u.full_name = 'Meera Joshi (Sample Donor)' AND d.status = 'eligible'
           LIMIT 1`
        );
        if (existingSeedDonor.rows.length === 0) {
          const seedDonorUser = await client.query(
            `INSERT INTO users (email, password_hash, role, full_name, phone, abha_id)
             VALUES ($1, $2, 'donor', 'Meera Joshi (Sample Donor)', '+91-9800000010', $3)
             RETURNING id`,
            [`demo-seed-donor-${hex}@bloodbridge.demo`, passwordHash, generateDemoAbhaId()]
          );
          await client.query(
            `INSERT INTO donors (
               user_id, blood_type, gender, date_of_birth, address, status,
               screening_passed, last_screened_at
             )
             VALUES ($1, 'O+', 'Female', '1995-04-12', '22 Park Street', 'eligible', true, NOW())`,
            [seedDonorUser.rows[0].id]
          );
        }

        // Seed 1 sample partner hospital + pending blood request (reuse if already seeded)
        const existingSeedHosp = await client.query(
          `SELECT id FROM hospitals WHERE hospital_name = 'City Trauma & Medical Center' LIMIT 1`
        );
        let seedHospId = existingSeedHosp.rows[0]?.id;
        if (!seedHospId) {
          const seedHospUser = await client.query(
            `INSERT INTO users (email, password_hash, role, full_name, phone)
             VALUES ($1, $2, 'hospital_admin', 'City Trauma Desk', '+91-9800000011')
             RETURNING id`,
            [`demo-seed-hosp-${hex}@bloodbridge.demo`, passwordHash]
          );
          const seedHosp = await client.query(
            `INSERT INTO hospitals (user_id, hospital_name, registration_no, address, city, state, zip_code, is_verified)
             VALUES ($1, 'City Trauma & Medical Center', $2, '10 Ring Road', 'Bengaluru', 'Karnataka', '560001', true)
             RETURNING id`,
            [seedHospUser.rows[0].id, `HOSP-SEED-${hex.slice(0, 6).toUpperCase()}`]
          );
          seedHospId = seedHosp.rows[0].id;
        }
        const existingPendingReq = await client.query(
          `SELECT id FROM blood_requests
           WHERE hospital_id = $1 AND patient_name = 'Arjun Mehta' AND status = 'pending' AND required_by > NOW()
           LIMIT 1`,
          [seedHospId]
        );
        if (existingPendingReq.rows.length === 0) {
          await client.query(
            `INSERT INTO blood_requests (
               hospital_id, blood_group, component_type, units_required, urgency,
               patient_name, diagnosis, required_by, status
             )
             VALUES ($1, 'O+', 'PRBC', 2, 'urgent', 'Arjun Mehta', 'Post-op hemoglobin support', NOW() + INTERVAL '24 hours', 'pending')`,
            [seedHospId]
          );
        }

        await client.query(
          `INSERT INTO notifications (user_id, type, title, message)
           VALUES
             ($1, 'expiry_warning', 'Batch Expiring Within 4 Days', 'A+ Whole Blood (2 units) expires in 4 days.'),
             ($1, 'urgent_blood_request', 'URGENT Blood Request from City Trauma & Medical Center', '2u O+ PRBC requested for Arjun Mehta.')`,
          [createdUser.id]
        );
      } else if (role === 'hospital_admin') {
        const hospRes = await client.query(
          `INSERT INTO hospitals (user_id, hospital_name, registration_no, address, city, state, zip_code, is_verified)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true)
           RETURNING id, hospital_name`,
          [
            createdUser.id,
            'St. Jude Medical Center',
            `HOSP-DEMO-${hex.slice(0, 6).toUpperCase()}`,
            '88 Residency Road',
            'Bengaluru',
            'Karnataka',
            '560025',
          ]
        );
        const hospId = hospRes.rows[0].id;
        createdUser.hospital_id = hospId;
        createdUser.hospital_name = hospRes.rows[0].hospital_name;

        // Reuse existing Regional Central Blood Bank if already seeded to avoid duplicate stock rows
        const existingPartnerBank = await client.query(
          `SELECT id, user_id FROM blood_banks WHERE name = 'Regional Central Blood Bank' LIMIT 1`
        );
        let partnerBankId = existingPartnerBank.rows[0]?.id;
        let partnerUserId = existingPartnerBank.rows[0]?.user_id;
        let invAId;

        if (!partnerBankId) {
          const seedBankUser = await client.query(
            `INSERT INTO users (email, password_hash, role, full_name, phone)
             VALUES ($1, $2, 'blood_bank_staff', 'Partner Bank Coordinator', '+91-9800000020')
             RETURNING id`,
            [`demo-seed-bank-${hex}@bloodbridge.demo`, passwordHash]
          );
          partnerUserId = seedBankUser.rows[0].id;
          const seedBank = await client.query(
            `INSERT INTO blood_banks (user_id, name, address, phone, license_number, is_active)
             VALUES ($1, 'Regional Central Blood Bank', '15 MG Road', '+91-9800000021', $2, true)
             RETURNING id`,
            [partnerUserId, `BB-PARTNER-${hex.slice(0, 6).toUpperCase()}`]
          );
          partnerBankId = seedBank.rows[0].id;

          const invA = await client.query(
            `INSERT INTO inventory (
               blood_bank_id, blood_type, component_type, units_total, units_available,
               collection_date, expiry_date, status, tti_status
             )
             VALUES ($1, 'A+', 'Whole Blood', 4, 3, CURRENT_DATE - 10, CURRENT_DATE + 25, 'available', 'cleared')
             RETURNING id`,
            [partnerBankId]
          );
          invAId = invA.rows[0].id;
          await client.query(
            `INSERT INTO inventory (
               blood_bank_id, blood_type, component_type, units_total, units_available,
               collection_date, expiry_date, status, tti_status
             )
             VALUES
               ($1, 'O+', 'PRBC', 5, 5, CURRENT_DATE - 8, CURRENT_DATE + 34, 'available', 'cleared'),
               ($1, 'B+', 'Platelets', 2, 2, CURRENT_DATE - 1, CURRENT_DATE + 4, 'available', 'cleared')`,
            [partnerBankId]
          );
        } else {
          const existingInvA = await client.query(
            `SELECT id FROM inventory WHERE blood_bank_id = $1 ORDER BY id ASC LIMIT 1`,
            [partnerBankId]
          );
          invAId = existingInvA.rows[0]?.id;
          if (!invAId) {
            const invA = await client.query(
              `INSERT INTO inventory (
                 blood_bank_id, blood_type, component_type, units_total, units_available,
                 collection_date, expiry_date, status, tti_status
               )
               VALUES ($1, 'A+', 'Whole Blood', 4, 3, CURRENT_DATE - 10, CURRENT_DATE + 25, 'available', 'cleared')
               RETURNING id`,
              [partnerBankId]
            );
            invAId = invA.rows[0].id;
          }
        }

        await client.query(
          `INSERT INTO blood_requests (
             hospital_id, blood_group, component_type, units_required, units_fulfilled,
             urgency, patient_name, diagnosis, required_by, status
           )
           VALUES ($1, 'O+', 'PRBC', 2, 0, 'urgent', 'Priya Nair', 'Elective Orthopedic Surgery', NOW() + INTERVAL '18 hours', 'pending')`,
          [hospId]
        );

        const partialReq = await client.query(
          `INSERT INTO blood_requests (
             hospital_id, blood_group, component_type, units_required, units_fulfilled,
             urgency, patient_name, diagnosis, required_by, status
           )
           VALUES ($1, 'A+', 'Whole Blood', 3, 1, 'critical', 'Rohan Kapoor', 'Emergency Trauma Support', NOW() + INTERVAL '12 hours', 'partially_fulfilled')
           RETURNING id`,
          [hospId]
        );

        await client.query(
          `INSERT INTO dispatch_logs (request_id, blood_bank_id, inventory_id, units_dispatched, dispatched_by)
           VALUES ($1, $2, $3, 1, $4)`,
          [partialReq.rows[0].id, partnerBankId, invAId, partnerUserId]
        );
      } else if (role === 'donor') {
        const donorRes = await client.query(
          `INSERT INTO donors (
             user_id, blood_type, gender, date_of_birth, address, status,
             total_donations, last_donation_date, next_eligible_date,
             screening_passed, last_screened_at
           )
           VALUES (
             $1, 'O+', 'Male', '1994-06-15', '14 Indiranagar, Bengaluru', 'eligible',
             2, CURRENT_DATE - 70, CURRENT_DATE - 14, true, NOW()
           )
           RETURNING id`,
          [createdUser.id]
        );
        const donorId = donorRes.rows[0].id;
        createdUser.donor_id = donorId;

        const seedBankUser = await client.query(
          `INSERT INTO users (email, password_hash, role, full_name, phone)
           VALUES ($1, $2, 'blood_bank_staff', 'Lifeline Medical Officer', '+91-9800000030')
           RETURNING id`,
          [`demo-seed-bank-${hex}@bloodbridge.demo`, passwordHash]
        );
        const seedBank = await client.query(
          `INSERT INTO blood_banks (user_id, name, address, phone, license_number, is_active)
           VALUES ($1, 'Lifeline Metro Blood Bank', '77 Richmond Circle', '+91-9800000031', $2, true)
           RETURNING id`,
          [seedBankUser.rows[0].id, `BB-LIFE-${hex.slice(0, 6).toUpperCase()}`]
        );
        const bankId = seedBank.rows[0].id;

        await client.query(
          `INSERT INTO donations (
             donor_id, blood_bank_id, blood_type, component_type, units,
             donation_type, donation_date, hemoglobin_reading, tti_status, recorded_by
           )
           VALUES
             ($1, $2, 'O+', 'PRBC', 1, 'voluntary', CURRENT_DATE - 140, 14.1, 'cleared', $3),
             ($1, $2, 'O+', 'Whole Blood', 1, 'voluntary', CURRENT_DATE - 70, 13.8, 'cleared', $3)`,
          [donorId, bankId, seedBankUser.rows[0].id]
        );
      }

      return createdUser;
    });

    const token = signUserToken(user);
    return res.status(200).json({ user, token, demo: true });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT u.id, u.email, u.role, u.full_name, u.phone, u.abha_id, u.created_at,
              bb.id AS blood_bank_id, bb.name AS blood_bank_name,
              bb.address AS blood_bank_address, bb.phone AS blood_bank_phone, bb.license_number,
              h.id AS hospital_id, h.hospital_name AS hospital_name,
              d.id AS donor_id
       FROM users u
       LEFT JOIN blood_banks bb ON bb.user_id = u.id
       LEFT JOIN hospitals h ON h.user_id = u.id
       LEFT JOIN donors d ON d.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('User not found.');
    }

    return res.json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function updateBank(req, res, next) {
  try {
    if (req.user.role !== 'blood_bank_staff') {
      throw AppError.forbidden('Only blood bank staff can update bank profiles.');
    }

    const { name, address, phone, license_number } = req.body || {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedAddress = typeof address === 'string' ? address.trim() : '';
    const trimmedPhone =
      phone === undefined
        ? undefined
        : typeof phone === 'string' && phone.trim()
        ? phone.trim()
        : null;
    const trimmedLicense =
      license_number === undefined
        ? undefined
        : typeof license_number === 'string' && license_number.trim()
        ? license_number.trim()
        : null;

    if (!trimmedName || !trimmedAddress) {
      throw AppError.badRequest('Bank name and address are required.');
    }

    const result = await pool.query(
      `UPDATE blood_banks
       SET name = $1,
           address = $2,
           phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
           license_number = CASE WHEN $5::boolean THEN $6 ELSE license_number END,
           updated_at = NOW()
       WHERE user_id = $7
       RETURNING *`,
      [
        trimmedName,
        trimmedAddress,
        trimmedPhone !== undefined,
        trimmedPhone ?? null,
        trimmedLicense !== undefined,
        trimmedLicense ?? null,
        req.user.id,
      ]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Blood bank profile not found.');
    }

    return res.json({ bank: result.rows[0], message: 'Blood bank profile updated.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  demoLogin,
  me,
  updateBank,
};
