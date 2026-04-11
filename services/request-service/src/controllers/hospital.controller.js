const pool = require('../../../../shared/db/pool');

exports.registerHospital = async (req, res, next) => {
  try {
    const { hospital_name, registration_no, address, city, state, zip_code } = req.body;
    
    // We expect the auth middleware (from API Gateway/Auth service) to pass user_id
    if (!req.user || req.user.role !== 'hospital_admin') {
      return res.status(403).json({ error: 'Only hospital_admin can register a hospital profile' });
    }

    const query = `
      INSERT INTO hospitals (user_id, hospital_name, registration_no, address, city, state, zip_code)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    const values = [req.user.id, hospital_name, registration_no, address, city, state, zip_code];
    
    const result = await pool.query(query, values);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.constraint === 'idx_hospitals_user_id') {
      return res.status(400).json({ error: 'Hospital profile already exists for this user' });
    }
    next(err);
  }
};

exports.getHospitalProfile = async (req, res, next) => {
  try {
    const query = `SELECT * FROM hospitals WHERE user_id = $1`;
    const result = await pool.query(query, [req.user.id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Hospital profile not found' });
    }
    
    res.status(200).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
};
