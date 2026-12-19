const pool = require('../../../../shared/db/pool');
const { parsePositiveInt, clampLimit } = require('../../../../shared/utils/validators');

/**
 * POST /api/notifications/send
 * Internal endpoint — called by other services to push a notification.
 * Body: { user_id, type, title, message, meta }
 */
exports.send = async (req, res, next) => {
  try {
    const { user_id, type, title, message, meta } = req.body;

    if (!user_id || !type || !message) {
      return res.status(400).json({ error: 'user_id, type and message are required' });
    }

    const result = await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, meta)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user_id, type, title || type, message, meta ? JSON.stringify(meta) : null]
    );

    res.status(201).json({ notification: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/notifications
 * Returns notifications for the authenticated user, newest first.
 * Query: ?limit=20&unread_only=true
 */
exports.list = async (req, res, next) => {
  try {
    const { limit = 20, unread_only } = req.query;
    const userId = req.user.id;

    let query = `SELECT * FROM notifications WHERE user_id = $1`;
    const params = [userId];

    if (unread_only === 'true') {
      query += ` AND read = false`;
    }

    params.push(clampLimit(limit, 20, 100));
    query += ` ORDER BY created_at DESC LIMIT $${params.length}`;

    const result = await pool.query(query, params);

    // Return unread count alongside
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read = false`,
      [userId]
    );

    res.json({
      notifications: result.rows,
      unread_count: parseInt(countResult.rows[0].count),
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read.
 */
exports.markRead = async (req, res, next) => {
  try {
    const notificationId = parsePositiveInt(req.params.id);
    if (!notificationId) {
      return res.status(400).json({ error: 'Invalid notification ID' });
    }

    const result = await pool.query(
      `UPDATE notifications SET read = true, read_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ notification: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications for the authenticated user as read.
 */
exports.markAllRead = async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE notifications SET read = true, read_at = NOW()
       WHERE user_id = $1 AND read = false`,
      [req.user.id]
    );

    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/notifications/:id
 * Delete a notification by ID (owned by the authenticated user).
 */
exports.remove = async (req, res, next) => {
  try {
    const notificationId = parsePositiveInt(req.params.id);
    if (!notificationId) {
      return res.status(400).json({ error: 'Invalid notification ID' });
    }

    const result = await pool.query(
      `DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id`,
      [notificationId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ message: 'Notification deleted' });
  } catch (err) {
    next(err);
  }
};
