const express = require('express');
const router = express.Router();
const requestController = require('../controllers/request.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

router.post('/', verifyToken, requireRole('hospital_admin'), requestController.createRequest);
router.get('/my-requests', verifyToken, requireRole('hospital_admin'), requestController.getHospitalRequests);
router.get('/all', verifyToken, requireRole('blood_bank_staff'), requestController.getAllRequests);
router.patch('/:id/fulfill', verifyToken, requireRole('blood_bank_staff'), requestController.fulfillRequest);

module.exports = router;
