const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../../../../shared/db/pool');
const { JWT_SECRET } = require('../../../../shared/middleware/auth.middleware');
const { isValidEmail, VALID_ROLES } = require('../../../../shared/utils/validators');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/**
 * POST /api/auth/register
 * Register a new user (step 1 of donor registration).
 */
async function register(req, res) {
  try {
    const { email, password, full_name, phone, role, abha_id } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const trimmedName = typeof full_name === 'string' ? full_name.trim() : '';

    if (!normalizedEmail || !password || !trimmedName) {
      return res.status(400).json({ error: 'Email, password, and full_name are required.' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const userRole = role || 'donor';
    if (!VALID_ROLES.includes(userRole)) {
      return res.status(400).json({ error: 'Invalid role specified.' });
    }

    if (userRole === 'donor') {
      if (!abha_id) {
        return res.status(400).json({ error: 'ABHA ID is required for donors.' });
      }
      if (!/^\d{2}-\d{4}-\d{4}-\d{4}$/.test(abha_id)) {
        return res.status(400).json({ error: 'Invalid ABHA ID format. Expected XX-XXXX-XXXX-XXXX.' });
      }
    }

    // Check if user already exists
    const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(password, salt);

    const client = await pool.connect();
    let user;
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO users (email, password_hash, role, full_name, phone, abha_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, email, role, full_name, phone, abha_id, created_at`,
        [normalizedEmail, password_hash, userRole, trimmedName, phone || null, abha_id || null]
      );
      user = result.rows[0];

      // Auto-provision blood bank profile for blood_bank_staff accounts
      if (userRole === 'blood_bank_staff') {
        const defaultBankName = `${trimmedName.split(/\s+/)[0]}'s Blood Bank`;
        await client.query(
          `INSERT INTO blood_banks (user_id, name, address) VALUES ($1, $2, 'Pending Setup')`,
          [user.id, defaultBankName]
        );
      }

      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.status(201).json({ user, token });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed.' });
  }
}

/**
 * POST /api/auth/login
 * Authenticate user and return JWT.
 */
async function login(req, res) {
  try {
    const { email, password } = req.body;
    const identifier = typeof email === 'string' ? email.trim() : '';

    if (!identifier || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const result = await pool.query(
      'SELECT id, email, password_hash, role, full_name, phone, abha_id FROM users WHERE LOWER(email) = LOWER($1) OR abha_id = $1',
      [identifier]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Don't return password hash
    delete user.password_hash;

    res.json({ user, token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
}

/**
 * GET /api/auth/me
 * Get current authenticated user info.
 */
async function me(req, res) {
  try {
    const result = await pool.query(
      'SELECT id, email, role, full_name, phone, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Failed to fetch user.' });
  }
}

/**
 * PATCH /api/auth/update-bank
 * Blood bank staff can update their auto-provisioned bank profile with real details.
 */
async function updateBank(req, res) {
  try {
    if (req.user.role !== 'blood_bank_staff') {
      return res.status(403).json({ error: 'Only blood bank staff can update bank profiles.' });
    }

    const { name, address, license_number } = req.body;

    if (!name || !address) {
      return res.status(400).json({ error: 'Bank name and address are required.' });
    }

    const result = await pool.query(
      `UPDATE blood_banks 
       SET name = $1, address = $2, license_number = $3, updated_at = NOW()
       WHERE user_id = $4
       RETURNING *`,
      [name, address, license_number || null, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Blood bank profile not found.' });
    }

    res.json({ bank: result.rows[0], message: 'Blood bank profile updated.' });
  } catch (err) {
    console.error('Update bank error:', err);
    res.status(500).json({ error: 'Failed to update blood bank profile.' });
  }
}

module.exports = { register, login, me, updateBank };
