const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/notification.controller');
const { verifyToken } = require('../../../../shared/middleware/auth.middleware');

// Internal send endpoint — called by other services using the internal secret
// No JWT required; protected by INTERNAL_SECRET header instead
router.post('/send', (req, res, next) => {
  const secret = req.headers['x-internal-secret'];
  if (secret !== process.env.INTERNAL_SECRET) {
    return res.status(403).json({ error: 'Forbidden: invalid internal secret' });
  }
  next();
}, ctrl.send);

// User-facing routes — require JWT
router.use(verifyToken);

router.get('/', ctrl.list);
router.patch('/read-all', ctrl.markAllRead);
router.patch('/:id/read', ctrl.markRead);
router.delete('/:id', ctrl.remove);

module.exports = router;
