const pool = require('../../../../shared/db/pool');
const { parsePositiveInt } = require('../../../../shared/utils/validators');

/**
 * Expiry alert scanner — finds inventory expiring within 7 days.
 * In production, this would be called by a node-cron daily job.
 * Exposed as both a callable function and an API endpoint for manual trigger.
 */
async function scanExpiringInventory() {
  try {
    const result = await pool.query(`
      SELECT i.id, i.blood_type, i.units_available, i.expiry_date, i.blood_bank_id,
             EXTRACT(DAY FROM i.expiry_date - CURRENT_DATE) as days_until_expiry
      FROM inventory i
      WHERE i.status = 'available'
        AND i.expiry_date <= CURRENT_DATE + INTERVAL '7 days'
        AND i.expiry_date > CURRENT_DATE
        AND i.units_available > 0
      ORDER BY i.expiry_date ASC
    `);

    return result.rows;
  } catch (err) {
    console.error('Expiry scan error:', err);
    return [];
  }
}

/**
 * GET /api/inventory/expiring
 * Returns units expiring within 7 days. Staff only.
 */
async function getExpiringInventory(req, res) {
  try {
    const items = await scanExpiringInventory();
    res.json({
      expiring: items,
      count: items.length,
      message: items.length > 0
        ? `⚠️ ${items.length} inventory item(s) expiring within 7 days`
        : '✓ No units expiring soon',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to scan expiring inventory.' });
  }
}

/**
 * PATCH /api/inventory/:id/discard
 * Discard expired units and log to wastage table. Staff only.
 */
async function discardInventory(req, res) {
  const client = await pool.connect();
  try {
    const inventoryId = parsePositiveInt(req.params.id);
    if (!inventoryId) {
      return res.status(400).json({ error: 'Invalid inventory ID.' });
    }
    const { reason } = req.body;

    if (!reason || reason.trim().length === 0) {
      return res.status(400).json({ error: 'Reason for discard is required.' });
    }

    await client.query('BEGIN');

    // Get inventory item
    const invResult = await client.query(
      'SELECT * FROM inventory WHERE id = $1',
      [inventoryId]
    );

    if (invResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Inventory item not found.' });
    }

    const item = invResult.rows[0];

    // Update inventory status to expired
    await client.query(
      `UPDATE inventory SET status = 'expired', units_available = 0, updated_at = NOW() WHERE id = $1`,
      [inventoryId]
    );

    // Write to wastage log
    await client.query(
      `INSERT INTO inventory_wastage_log (inventory_id, blood_type, units_wasted, reason, discarded_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [inventoryId, item.blood_type, item.units_available, reason.trim(), req.user.id]
    );

    await client.query('COMMIT');

    res.json({ message: 'Inventory discarded and logged to wastage.', item });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Discard error:', err);
    res.status(500).json({ error: 'Failed to discard inventory.' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/inventory/wastage
 * Get wastage log. Staff only.
 */
async function getWastageLog(req, res) {
  try {
    const result = await pool.query(`
      SELECT w.*, u.full_name as discarded_by_name
      FROM inventory_wastage_log w
      LEFT JOIN users u ON w.discarded_by = u.id
      ORDER BY w.created_at DESC
    `);
    res.json({ wastage: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch wastage log.' });
  }
}

module.exports = { scanExpiringInventory, getExpiringInventory, discardInventory, getWastageLog };
