const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');
const {
  parsePositiveInt,
  VALID_BLOOD_TYPES,
  VALID_INVENTORY_STATUSES,
} = require('../../utils/validators');

async function getCallerBloodBankId(userId, db = pool) {
  const bankRes = await db.query('SELECT id FROM blood_banks WHERE user_id = $1', [userId]);
  if (bankRes.rows.length === 0) {
    throw AppError.forbidden('Blood bank profile not found.');
  }
  return bankRes.rows[0].id;
}

async function listInventory(req, res, next) {
  try {
    const bloodBankId = await getCallerBloodBankId(req.user.id);
    const { blood_type, status = 'available' } = req.query;

    if (blood_type && !VALID_BLOOD_TYPES.includes(blood_type)) {
      throw AppError.badRequest('Invalid blood_type filter.');
    }
    if (status && !VALID_INVENTORY_STATUSES.includes(status)) {
      throw AppError.badRequest('Invalid status filter.');
    }

    let query = `
      SELECT i.*, d.donor_id, u.full_name AS donor_name
      FROM inventory i
      LEFT JOIN donations d ON i.donation_id = d.id
      LEFT JOIN donors dn ON d.donor_id = dn.id
      LEFT JOIN users u ON dn.user_id = u.id
      WHERE i.blood_bank_id = $1
    `;
    const params = [bloodBankId];

    if (blood_type) {
      params.push(blood_type);
      query += ` AND i.blood_type = $${params.length}`;
    }

    if (status) {
      params.push(status);
      query += ` AND i.status = $${params.length}`;
    }

    query += ' ORDER BY i.expiry_date ASC, i.collection_date ASC';

    const result = await pool.query(query, params);
    return res.json({ inventory: result.rows, count: result.rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getAvailability(req, res, next) {
  try {
    const params = [];
    let bankFilter = '';

    if (req.user.role === 'blood_bank_staff') {
      const bloodBankId = await getCallerBloodBankId(req.user.id);
      params.push(bloodBankId);
      bankFilter = ` AND blood_bank_id = $${params.length}`;
    }

    const result = await pool.query(
      `SELECT
         blood_type,
         COUNT(*) AS total_rows,
         SUM(units_available) AS units_available,
         SUM(units_reserved) AS units_reserved,
         MIN(expiry_date) AS earliest_expiry,
         COUNT(CASE WHEN expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 1 END) AS expiring_soon
       FROM inventory
       WHERE status = 'available'
         AND units_available > 0
         AND expiry_date > CURRENT_DATE
         ${bankFilter}
       GROUP BY blood_type
       ORDER BY blood_type`,
      params
    );

    return res.json({ availability: result.rows });
  } catch (err) {
    return next(err);
  }
}

async function getInventoryItem(req, res, next) {
  try {
    const itemId = parsePositiveInt(req.params.id);
    if (!itemId) {
      throw AppError.badRequest('Invalid inventory ID.');
    }

    const bloodBankId = await getCallerBloodBankId(req.user.id);

    const result = await pool.query(
      `SELECT i.*, d.donor_id, d.donation_date
       FROM inventory i
       LEFT JOIN donations d ON i.donation_id = d.id
       WHERE i.id = $1`,
      [itemId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Inventory item not found.');
    }

    const item = result.rows[0];
    if (item.blood_bank_id !== bloodBankId) {
      throw AppError.forbidden('Forbidden. Inventory item belongs to another blood bank.');
    }

    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCallerBloodBankId,
  listInventory,
  getAvailability,
  getInventoryItem,
};
