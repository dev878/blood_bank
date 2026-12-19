const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { parsePositiveInt } = require('../../utils/validators');
const {
  getCallerBloodBankId,
  syncExpiredInventory,
  checkAndNotifyLowStock,
} = require('./inventory.controller');

async function scanExpiringInventory(bloodBankId, db = pool) {
  await syncExpiredInventory(db);
  const result = await db.query(
    `SELECT i.id, i.blood_type, i.component_type, i.units_available, i.expiry_date, i.blood_bank_id,
            EXTRACT(DAY FROM i.expiry_date - CURRENT_DATE) AS days_until_expiry
     FROM inventory i
     WHERE i.blood_bank_id = $1
       AND i.status = 'available'
       AND i.units_available > 0
       AND i.expiry_date <= CURRENT_DATE + INTERVAL '7 days'
     ORDER BY i.expiry_date ASC`,
    [bloodBankId]
  );

  return result.rows;
}

async function getExpiringInventory(req, res, next) {
  try {
    const bloodBankId = await getCallerBloodBankId(req.user.id);
    const items = await scanExpiringInventory(bloodBankId);

    return res.json({
      expiring: items,
      count: items.length,
      message:
        items.length > 0
          ? `${items.length} inventory item(s) expiring within 7 days`
          : 'No units expiring soon',
    });
  } catch (err) {
    return next(err);
  }
}

async function discardInventory(req, res, next) {
  try {
    const inventoryId = parsePositiveInt(req.params.id);
    if (!inventoryId) {
      throw AppError.badRequest('Invalid inventory ID.');
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      throw AppError.badRequest('Reason for discard is required.');
    }

    const bloodBankId = await getCallerBloodBankId(req.user.id);

    const updatedItem = await withTransaction(async (client) => {
      const invResult = await client.query(
        'SELECT * FROM inventory WHERE id = $1 FOR UPDATE',
        [inventoryId]
      );

      if (invResult.rows.length === 0) {
        throw AppError.notFound('Inventory item not found.');
      }

      const item = invResult.rows[0];
      if (item.blood_bank_id !== bloodBankId) {
        throw AppError.forbidden('Forbidden. Cannot discard inventory belonging to another blood bank.');
      }

      const discardableStatus = item.status === 'available' || item.status === 'quarantine';
      const remainingUnits = Number(item.units_available) + Number(item.units_reserved || 0);
      if (!discardableStatus || remainingUnits <= 0) {
        throw AppError.conflict(
          `Cannot discard inventory with status '${item.status}' and ${item.units_available} available units.`
        );
      }

      const updateRes = await client.query(
        `UPDATE inventory
         SET status = 'discarded', units_available = 0, units_reserved = 0, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [inventoryId]
      );

      await client.query(
        `UPDATE inventory_reservations
         SET crossmatch_status = 'released', updated_at = NOW()
         WHERE inventory_id = $1 AND crossmatch_status = 'compatible'`,
        [inventoryId]
      );

      const unitsWasted = Number(item.units_available) > 0 ? Number(item.units_available) : remainingUnits;
      await client.query(
        `INSERT INTO inventory_wastage_log (inventory_id, blood_type, units_wasted, reason, discarded_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [inventoryId, item.blood_type, unitsWasted, reason, req.user.id]
      );

      return updateRes.rows[0];
    });

    await checkAndNotifyLowStock(bloodBankId, updatedItem.blood_type);

    return res.json({
      message: 'Inventory discarded and logged to wastage.',
      item: updatedItem,
    });
  } catch (err) {
    return next(err);
  }
}

async function getWastageLog(req, res, next) {
  try {
    const bloodBankId = await getCallerBloodBankId(req.user.id);
    const result = await pool.query(
      `SELECT w.*, i.component_type, u.full_name AS discarded_by_name
       FROM inventory_wastage_log w
       JOIN inventory i ON w.inventory_id = i.id
       LEFT JOIN users u ON w.discarded_by = u.id
       WHERE i.blood_bank_id = $1
       ORDER BY w.created_at DESC`,
      [bloodBankId]
    );

    return res.json({ wastage: result.rows, count: result.rows.length });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  scanExpiringInventory,
  getExpiringInventory,
  discardInventory,
  getWastageLog,
};
