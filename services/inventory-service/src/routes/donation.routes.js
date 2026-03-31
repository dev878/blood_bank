const express = require('express');
const router = express.Router();
const { recordDonation, listDonations, getDonation } = require('../controllers/donation.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

router.use(verifyToken);

router.post('/', requireRole('blood_bank_staff'), recordDonation);
router.get('/', requireRole('donor', 'blood_bank_staff'), listDonations);
router.get('/:id', requireRole('donor', 'blood_bank_staff'), getDonation);

module.exports = router;
