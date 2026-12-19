const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/notification.controller');
const { verifyToken } = require('../../../../shared/middleware/auth.middleware');
const { resolveInternalSecret } = require('../../../../shared/utils/notify');

/**
 * Constant-time verification of the internal service-to-service header.
 * Rejects empty/unconfigured secrets rather than allowing `undefined === undefined`.
 */
function verifyInternalSecret(req, res, next) {
  const expected = resolveInternalSecret();
  const provided = typeof req.headers['x-internal-secret'] === 'string'
    ? req.headers['x-internal-secret']
    : '';

  if (!expected || !provided) {
    return res.status(403).json({ error: 'Forbidden: invalid internal secret' });
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return res.status(403).json({ error: 'Forbidden: invalid internal secret' });
  }

  next();
}

// Internal send endpoint — called only by sibling services
router.post('/send', verifyInternalSecret, ctrl.send);

// User-facing routes — require JWT
router.use(verifyToken);

router.get('/', ctrl.list);
router.patch('/read-all', ctrl.markAllRead);
router.patch('/:id/read', ctrl.markRead);
router.delete('/:id', ctrl.remove);

module.exports = router;
module.exports.verifyInternalSecret = verifyInternalSecret;
