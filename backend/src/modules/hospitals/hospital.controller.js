const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');

async function registerHospital(req, res, next) {
  try {
    const {
      hospital_name,
      registration_no,
      address,
      city,
      state,
      zip_code,
    } = req.body || {};

    const trimmedName = typeof hospital_name === 'string' ? hospital_name.trim() : '';
    const trimmedAddress = typeof address === 'string' ? address.trim() : '';
    const trimmedCity = typeof city === 'string' ? city.trim() : '';
    const trimmedState = typeof state === 'string' ? state.trim() : '';

    if (!trimmedName || !trimmedAddress || !trimmedCity || !trimmedState) {
      throw AppError.badRequest('hospital_name, address, city, and state are required.');
    }

    const existing = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [req.user.id]);
    if (existing.rows.length > 0) {
      throw AppError.conflict('Hospital profile already exists for this user.');
    }

    const result = await pool.query(
      `INSERT INTO hospitals (user_id, hospital_name, registration_no, address, city, state, zip_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        req.user.id,
        trimmedName,
        typeof registration_no === 'string' && registration_no.trim() ? registration_no.trim() : null,
        trimmedAddress,
        trimmedCity,
        trimmedState,
        typeof zip_code === 'string' && zip_code.trim() ? zip_code.trim() : null,
      ]
    );

    return res.status(201).json({ hospital: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function getHospitalProfile(req, res, next) {
  try {
    const result = await pool.query('SELECT * FROM hospitals WHERE user_id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      throw AppError.notFound('Hospital profile not found.');
    }
    return res.status(200).json({ hospital: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  registerHospital,
  getHospitalProfile,
};
