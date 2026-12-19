const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, withTransaction } = require('../../config/db');
const { resolveJwtSecret, getJwtExpiresIn } = require('../../config/env');
const AppError = require('../../errors/AppError');
const { isValidEmail, isValidAbhaId, VALID_ROLES } = require('../../utils/validators');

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
           RETURNING id, name`,
          [createdUser.id, bankName, bankAddress, trimmedPhone, bankLicense]
        );
        createdUser.blood_bank_id = bankResult.rows[0]?.id || null;
        createdUser.blood_bank_name = bankResult.rows[0]?.name || bankName;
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
    const { email, identifier, password } = req.body || {};
    const rawIdentifier =
      typeof identifier === 'string' && identifier.trim()
        ? identifier.trim()
        : typeof email === 'string'
        ? email.trim()
        : '';

    if (!rawIdentifier || typeof password !== 'string' || !password) {
      throw AppError.badRequest('Email/ABHA ID and password are required.');
    }

    const result = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, u.phone, u.abha_id,
              bb.id AS blood_bank_id, bb.name AS blood_bank_name,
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

    delete user.password_hash;
    const token = signUserToken(user);

    return res.status(200).json({ user, token });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT u.id, u.email, u.role, u.full_name, u.phone, u.abha_id, u.created_at,
              bb.id AS blood_bank_id, bb.name AS blood_bank_name,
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
  me,
  updateBank,
};
