const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const {
  parsePositiveInt,
  VALID_BLOOD_TYPES,
  VALID_INVENTORY_STATUSES,
  VALID_COMPONENT_TYPES,
} = require('../../utils/validators');
const { createNotification } = require('../../services/notification.service');

const LOW_STOCK_THRESHOLD = 3;

async function getCallerBloodBankId(userId, db = pool) {
  const bankRes = await db.query('SELECT id FROM blood_banks WHERE user_id = $1', [userId]);
  if (bankRes.rows.length === 0) {
    throw AppError.forbidden('Blood bank profile not found.');
  }
  return bankRes.rows[0].id;
}

/**
 * Lazily mark expired available inventory rows as 'expired' so summaries and lists stay consistent.
 */
async function syncExpiredInventory(db = pool) {
  await db.query(
    `UPDATE inventory
     SET status = 'expired', updated_at = NOW()
     WHERE status = 'available' AND expiry_date <= CURRENT_DATE`
  );
}

/**
 * Emit a low-stock alert notification if a blood type drops below threshold at a blood bank.
 * Non-throwing so business transactions are never disrupted.
 */
async function checkAndNotifyLowStock(bloodBankId, bloodType, db = pool) {
  try {
    const stockRes = await db.query(
      `SELECT COALESCE(SUM(units_available), 0) AS total_units
       FROM inventory
       WHERE blood_bank_id = $1
         AND blood_type = $2
         AND status = 'available'
         AND tti_status = 'cleared'
         AND expiry_date > CURRENT_DATE`,
      [bloodBankId, bloodType]
    );
    const totalUnits = Number(stockRes.rows[0]?.total_units ?? 0);
    if (totalUnits >= LOW_STOCK_THRESHOLD) return;

    const bankRes = await db.query('SELECT user_id, name FROM blood_banks WHERE id = $1', [
      bloodBankId,
    ]);
    if (bankRes.rows.length === 0) return;

    const { user_id: userId, name: bankName } = bankRes.rows[0];
    await createNotification(
      {
        user_id: userId,
        type: 'low_stock_alert',
        title: `Low Stock Alert: ${bloodType}`,
        message: `${bloodType} inventory at ${bankName} is down to ${totalUnits} unit(s) (below ${LOW_STOCK_THRESHOLD}-unit safety threshold).`,
        meta: {
          blood_bank_id: bloodBankId,
          blood_type: bloodType,
          units_available: totalUnits,
          threshold: LOW_STOCK_THRESHOLD,
        },
      },
      db
    );
  } catch (err) {
    console.warn('[inventory] Low stock alert check failed:', err.message);
  }
}

async function listInventory(req, res, next) {
  try {
    const bloodBankId = await getCallerBloodBankId(req.user.id);
    const { blood_type, component_type, status = 'available' } = req.query;

    if (blood_type && !VALID_BLOOD_TYPES.includes(blood_type)) {
      throw AppError.badRequest('Invalid blood_type filter.');
    }
    if (component_type && !VALID_COMPONENT_TYPES.includes(component_type)) {
      throw AppError.badRequest('Invalid component_type filter.');
    }
    if (status && status !== 'all' && !VALID_INVENTORY_STATUSES.includes(status)) {
      throw AppError.badRequest('Invalid status filter.');
    }

    await syncExpiredInventory();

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

    if (component_type) {
      params.push(component_type);
      query += ` AND i.component_type = $${params.length}`;
    }

    if (status && status !== 'all') {
      if (status === 'reserved') {
        query += ` AND (i.status = 'reserved' OR i.units_reserved > 0)`;
      } else if (status === 'available') {
        query += ` AND i.status = 'available' AND i.units_available > 0`;
      } else {
        params.push(status);
        query += ` AND i.status = $${params.length}`;
      }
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
    await syncExpiredInventory();

    if (req.user.role === 'blood_bank_staff') {
      const bloodBankId = await getCallerBloodBankId(req.user.id);
      const result = await pool.query(
        `SELECT
           blood_type,
           component_type,
           COUNT(*) AS total_rows,
           SUM(units_available) AS units_available,
           SUM(units_reserved) AS units_reserved,
           MIN(expiry_date) AS earliest_expiry,
           COUNT(CASE WHEN expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 1 END) AS expiring_soon
         FROM inventory
         WHERE status = 'available'
           AND tti_status = 'cleared'
           AND units_available > 0
           AND expiry_date > CURRENT_DATE
           AND blood_bank_id = $1
         GROUP BY blood_type, component_type
         ORDER BY blood_type, component_type`,
        [bloodBankId]
      );
      return res.json({ availability: result.rows });
    }

    const [aggResult, byBankResult] = await Promise.all([
      pool.query(
        `SELECT
           i.blood_type,
           i.component_type,
           COUNT(*) AS total_rows,
           SUM(i.units_available) AS units_available,
           SUM(i.units_reserved) AS units_reserved,
           MIN(i.expiry_date) AS earliest_expiry,
           COUNT(CASE WHEN i.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 1 END) AS expiring_soon
         FROM inventory i
         JOIN blood_banks bb ON i.blood_bank_id = bb.id
         WHERE bb.is_active = true
           AND i.status = 'available'
           AND i.tti_status = 'cleared'
           AND i.units_available > 0
           AND i.expiry_date > CURRENT_DATE
         GROUP BY i.blood_type, i.component_type
         ORDER BY i.blood_type, i.component_type`
      ),
      pool.query(
        `SELECT
           bb.id AS blood_bank_id,
           bb.name AS blood_bank_name,
           bb.address AS blood_bank_address,
           bb.phone AS blood_bank_phone,
           i.blood_type,
           i.component_type,
           SUM(i.units_available) AS units_available,
           SUM(i.units_reserved) AS units_reserved,
           MIN(i.expiry_date) AS earliest_expiry
         FROM inventory i
         JOIN blood_banks bb ON i.blood_bank_id = bb.id
         WHERE bb.is_active = true
           AND i.status = 'available'
           AND i.tti_status = 'cleared'
           AND i.units_available > 0
           AND i.expiry_date > CURRENT_DATE
         GROUP BY bb.id, bb.name, bb.address, bb.phone, i.blood_type, i.component_type
         ORDER BY bb.name ASC, i.blood_type ASC, i.component_type ASC`
      ),
    ]);

    return res.json({
      availability: aggResult.rows,
      by_bank: byBankResult.rows,
    });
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
    await syncExpiredInventory();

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

async function updateTtiStatus(req, res, next) {
  try {
    const itemId = parsePositiveInt(req.params.id);
    if (!itemId) {
      throw AppError.badRequest('Invalid inventory ID.');
    }

    const { result: ttiResult, notes } = req.body || {};
    if (ttiResult !== 'cleared' && ttiResult !== 'reactive') {
      throw AppError.badRequest("result must be 'cleared' or 'reactive'.");
    }

    const bloodBankId = await getCallerBloodBankId(req.user.id);
    const trimmedNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;

    const updatedItem = await withTransaction(async (client) => {
      const invRes = await client.query('SELECT * FROM inventory WHERE id = $1 FOR UPDATE', [
        itemId,
      ]);
      if (invRes.rows.length === 0) {
        throw AppError.notFound('Inventory item not found.');
      }

      const item = invRes.rows[0];
      if (item.blood_bank_id !== bloodBankId) {
        throw AppError.forbidden('Forbidden. Inventory item belongs to another blood bank.');
      }

      if (item.status !== 'quarantine') {
        throw AppError.conflict(
          `Cannot update TTI status for inventory with status '${item.status}'.`
        );
      }

      if (ttiResult === 'cleared') {
        const updateRes = await client.query(
          `UPDATE inventory
           SET tti_status = 'cleared',
               status = CASE
                 WHEN expiry_date <= CURRENT_DATE THEN 'expired'::inventory_status
                 ELSE 'available'::inventory_status
               END,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [itemId]
        );
        if (item.donation_id) {
          await client.query(`UPDATE donations SET tti_status = 'cleared' WHERE id = $1`, [
            item.donation_id,
          ]);
        }
        return updateRes.rows[0];
      }

      const discardRes = await client.query(
        `UPDATE inventory
         SET tti_status = 'reactive',
             status = 'discarded',
             units_available = 0,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [itemId]
      );

      if (item.donation_id) {
        await client.query(`UPDATE donations SET tti_status = 'reactive' WHERE id = $1`, [
          item.donation_id,
        ]);
      }

      const unitsWasted = Number(item.units_available) || Number(item.units_total) || 1;
      const wastageReason = trimmedNotes
        ? `TTI Reactive: ${trimmedNotes}`
        : 'TTI Screening Reactive (Biohazard Quarantine Discard)';

      await client.query(
        `INSERT INTO inventory_wastage_log (inventory_id, blood_type, units_wasted, reason, discarded_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [itemId, item.blood_type, unitsWasted, wastageReason, req.user.id]
      );

      return discardRes.rows[0];
    });

    return res.json({
      item: updatedItem,
      message:
        ttiResult === 'cleared'
          ? 'TTI cleared. Unit released from quarantine.'
          : 'TTI reactive. Unit discarded and logged to wastage.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  LOW_STOCK_THRESHOLD,
  getCallerBloodBankId,
  syncExpiredInventory,
  checkAndNotifyLowStock,
  listInventory,
  getAvailability,
  getInventoryItem,
  updateTtiStatus,
};
