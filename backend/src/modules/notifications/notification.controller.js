const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { parsePositiveInt, clampLimit } = require('../../utils/validators');

async function list(req, res, next) {
  try {
    const { limit = 20, unread_only } = req.query;
    const userId = req.user.id;

    let query = 'SELECT * FROM notifications WHERE user_id = $1';
    const params = [userId];

    if (unread_only === 'true') {
      query += ' AND read = false';
    }

    params.push(clampLimit(limit, 20, 100));
    query += ` ORDER BY created_at DESC LIMIT $${params.length}`;

    const [result, countResult] = await Promise.all([
      pool.query(query, params),
      pool.query(
        'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read = false',
        [userId]
      ),
    ]);

    return res.json({
      notifications: result.rows,
      unread_count: parseInt(countResult.rows[0].count, 10) || 0,
    });
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const notificationId = parsePositiveInt(req.params.id);
    if (!notificationId) {
      throw AppError.badRequest('Invalid notification ID.');
    }

    const result = await pool.query(
      `UPDATE notifications
       SET read = true, read_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, req.user.id]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Notification not found.');
    }

    return res.json({ notification: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    await pool.query(
      `UPDATE notifications
       SET read = true, read_at = NOW()
       WHERE user_id = $1 AND read = false`,
      [req.user.id]
    );

    return res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const notificationId = parsePositiveInt(req.params.id);
    if (!notificationId) {
      throw AppError.badRequest('Invalid notification ID.');
    }

    const result = await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [notificationId, req.user.id]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Notification not found.');
    }

    return res.json({ message: 'Notification deleted' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  markRead,
  markAllRead,
  remove,
};
