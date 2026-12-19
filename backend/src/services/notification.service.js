const { pool } = require('../config/db');

/**
 * Create a single notification directly in-process.
 * Non-throwing: logs warnings if persistence fails so business transactions are never broken.
 */
async function createNotification({ user_id, type, title, message, meta }, db = pool) {
  if (!user_id || !type || !message) return null;
  try {
    const result = await db.query(
      `INSERT INTO notifications (user_id, type, title, message, meta)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user_id, type, title || type, message, meta ? JSON.stringify(meta) : null]
    );
    return result.rows[0] || null;
  } catch (err) {
    console.warn('[notification.service] Failed to create notification:', err.message);
    return null;
  }
}

/**
 * Notify all active blood bank staff accounts in-process (used for urgent/critical requests).
 */
async function notifyBloodBanks({ type, title, message, meta }) {
  try {
    const banksRes = await pool.query(
      'SELECT DISTINCT user_id FROM blood_banks WHERE is_active = true'
    );
    await Promise.all(
      banksRes.rows.map((row) =>
        createNotification({ user_id: row.user_id, type, title, message, meta })
      )
    );
  } catch (err) {
    console.warn('[notification.service] Failed to notify blood banks:', err.message);
  }
}

module.exports = {
  createNotification,
  notifyBloodBanks,
};
