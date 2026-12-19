const express = require('express');
const ctrl = require('./request.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

router.post('/', requireRole('hospital_admin'), ctrl.createRequest);
router.get('/my-requests', requireRole('hospital_admin'), ctrl.getHospitalRequests);
router.get('/all', requireRole('blood_bank_staff'), ctrl.getAllRequests);
router.patch('/:id/fulfill', requireRole('blood_bank_staff'), ctrl.fulfillRequest);
router.patch('/:id/cancel', requireRole('hospital_admin'), ctrl.cancelRequest);

module.exports = router;
