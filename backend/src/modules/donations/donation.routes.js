const express = require('express');
const ctrl = require('./donation.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

router.post('/', requireRole('blood_bank_staff'), ctrl.recordDonation);
router.get('/', requireRole('donor', 'blood_bank_staff'), ctrl.listDonations);
router.get('/:id', requireRole('donor', 'blood_bank_staff'), ctrl.getDonation);

module.exports = router;
