const express = require('express');
const ctrl = require('./auth.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');

const router = express.Router();
const authRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
const demoRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many demo sandbox attempts. Try again later.',
});

router.post('/register', authRateLimiter, ctrl.register);
router.post('/login', authRateLimiter, ctrl.login);
router.post('/demo', demoRateLimiter, ctrl.demoLogin);

router.get('/me', verifyToken, ctrl.me);
router.patch('/bank', verifyToken, requireRole('blood_bank_staff'), ctrl.updateBank);
router.patch('/update-bank', verifyToken, requireRole('blood_bank_staff'), ctrl.updateBank);

module.exports = router;
module.exports.authRateLimiter = authRateLimiter;
module.exports.demoRateLimiter = demoRateLimiter;
