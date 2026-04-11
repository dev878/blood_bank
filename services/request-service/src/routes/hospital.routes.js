const express = require('express');
const router = express.Router();
const hospitalController = require('../controllers/hospital.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

router.post('/register', verifyToken, requireRole('hospital_admin'), hospitalController.registerHospital);
router.get('/profile', verifyToken, requireRole('hospital_admin'), hospitalController.getHospitalProfile);

module.exports = router;
