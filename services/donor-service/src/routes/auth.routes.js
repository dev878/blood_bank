const express = require('express');
const router = express.Router();
const { register, login, me } = require('../controllers/auth.controller');
const { verifyToken } = require('../../../../shared/middleware/auth.middleware');

// Public routes
router.post('/register', register);
router.post('/login', login);

// Protected routes
router.get('/me', verifyToken, me);

module.exports = router;
