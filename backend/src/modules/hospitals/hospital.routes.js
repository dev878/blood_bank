const express = require('express');
const ctrl = require('./hospital.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken, requireRole('hospital_admin'));

router.post('/register', ctrl.registerHospital);
router.get('/register', ctrl.getHospitalProfile);
router.get('/me', ctrl.getHospitalProfile);
router.get('/profile', ctrl.getHospitalProfile);

module.exports = router;
