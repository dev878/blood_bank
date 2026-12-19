const express = require('express');
const ctrl = require('./request.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

router.post('/', requireRole('hospital_admin'), ctrl.createRequest);
router.get('/my-requests', requireRole('hospital_admin'), ctrl.getHospitalRequests);
router.get('/all', requireRole('blood_bank_staff'), ctrl.getAllRequests);

router.get('/:id', requireRole('hospital_admin', 'blood_bank_staff'), ctrl.getRequestById);
router.get('/:id/dispatches', requireRole('hospital_admin', 'blood_bank_staff'), ctrl.getRequestDispatches);

router.post('/:id/reserve', requireRole('blood_bank_staff'), ctrl.reserveForRequest);
router.patch('/:id/reserve', requireRole('blood_bank_staff'), ctrl.reserveForRequest);
router.delete('/:id/reserve/:reservationId', requireRole('blood_bank_staff'), ctrl.releaseReservation);
router.patch('/:id/fulfill', requireRole('blood_bank_staff'), ctrl.fulfillRequest);
router.patch('/:id/cancel', requireRole('hospital_admin'), ctrl.cancelRequest);

module.exports = router;
