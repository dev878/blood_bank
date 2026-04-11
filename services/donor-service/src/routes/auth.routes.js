const express = require('express');
const router = express.Router();
const { register, login, me, updateBank } = require('../controllers/auth.controller');
const { verifyToken } = require('../../../../shared/middleware/auth.middleware');

// Public routes
router.post('/register', register);
router.post('/login', login);

// Protected routes
router.get('/me', verifyToken, me);
router.patch('/update-bank', verifyToken, updateBank);

module.exports = router;
