const express = require('express');
const ctrl = require('./donor.controller');
const { getHealthPassport } = require('./healthPassport.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

// Donor self-service
router.post('/', requireRole('donor'), ctrl.createDonor);
router.get('/me', requireRole('donor'), ctrl.getMyDonorProfile);
router.post('/me/screening', requireRole('donor'), ctrl.submitScreening);

// Clinical lookup by email or ABHA ID (must precede /:id)
router.get('/lookup', requireRole('hospital_admin', 'blood_bank_staff'), ctrl.lookupDonor);

// Staff-only routes
router.get('/', requireRole('blood_bank_staff'), ctrl.listDonors);
router.patch('/:id/approve', requireRole('blood_bank_staff'), ctrl.approveDonor);
router.patch('/:id/defer', requireRole('blood_bank_staff'), ctrl.deferDonor);
router.patch('/:id/notes', requireRole('blood_bank_staff'), ctrl.updateStaffNotes);

// Restricted donor + staff profile & eligibility (hospital_admin intentionally excluded)
router.get('/:id', requireRole('donor', 'blood_bank_staff'), ctrl.getDonor);
router.get('/:id/eligibility', requireRole('donor', 'blood_bank_staff'), ctrl.getEligibility);

// Health passport (restricted to donor self or blood bank staff)
router.get('/:id/health-passport', requireRole('donor', 'blood_bank_staff'), getHealthPassport);

module.exports = router;
