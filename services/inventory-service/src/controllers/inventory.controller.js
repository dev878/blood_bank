const pool = require('../../../../shared/db/pool');
const { parsePositiveInt } = require('../../../../shared/utils/validators');

/**
 * GET /api/inventory
 * List inventory sorted by expiry_date ASC (FIFO — oldest first).
 */
async function listInventory(req, res) {
  try {
    const { blood_type, status = 'available', blood_bank_id } = req.query;

    let query = `
      SELECT i.*, d.donor_id, u.full_name as donor_name
      FROM inventory i
      LEFT JOIN donations d ON i.donation_id = d.id
      LEFT JOIN donors dn ON d.donor_id = dn.id
      LEFT JOIN users u ON dn.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (blood_type) {
      params.push(blood_type);
      query += ` AND i.blood_type = $${params.length}`;
    }

    if (status) {
      params.push(status);
      query += ` AND i.status = $${params.length}`;
    }

    if (blood_bank_id) {
      params.push(blood_bank_id);
      query += ` AND i.blood_bank_id = $${params.length}`;
    }

    // FIFO: oldest expiry first
    query += ' ORDER BY i.expiry_date ASC';

    const result = await pool.query(query, params);
    res.json({ inventory: result.rows, count: result.rows.length });
  } catch (err) {
    console.error('List inventory error:', err);
    res.status(500).json({ error: 'Failed to list inventory.' });
  }
}

/**
 * GET /api/inventory/availability
 * Aggregate availability by blood type. Used for dashboard summary.
 */
async function getAvailability(req, res) {
  try {
    const result = await pool.query(`
      SELECT
        blood_type,
        COUNT(*) as total_rows,
        SUM(units_available) as units_available,
        SUM(units_reserved) as units_reserved,
        MIN(expiry_date) as earliest_expiry,
        COUNT(CASE WHEN expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 1 END) as expiring_soon
      FROM inventory
      WHERE status = 'available'
      GROUP BY blood_type
      ORDER BY blood_type
    `);

    res.json({ availability: result.rows });
  } catch (err) {
    console.error('Get availability error:', err);
    res.status(500).json({ error: 'Failed to get availability.' });
  }
}

/**
 * GET /api/inventory/:id
 * Get single inventory item detail.
 */
async function getInventoryItem(req, res) {
  try {
    const itemId = parsePositiveInt(req.params.id);
    if (!itemId) {
      return res.status(400).json({ error: 'Invalid inventory ID.' });
    }

    const result = await pool.query(
      `SELECT i.*, d.donor_id, d.donation_date
       FROM inventory i
       LEFT JOIN donations d ON i.donation_id = d.id
       WHERE i.id = $1`,
      [itemId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Inventory item not found.' });
    }

    res.json({ item: result.rows[0] });
  } catch (err) {
    console.error('Get inventory item error:', err);
    res.status(500).json({ error: 'Failed to fetch inventory item.' });
  }
}

module.exports = { listInventory, getAvailability, getInventoryItem };
