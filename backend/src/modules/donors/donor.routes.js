const express = require('express');
const ctrl = require('./donor.controller');
const { getHealthPassport } = require('./healthPassport.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

// Donor self-service
router.post('/', requireRole('donor'), ctrl.createDonor);
router.get('/me', requireRole('donor'), ctrl.getMyDonorProfile);

// Clinical lookup by email or ABHA ID (must precede /:id)
router.get('/lookup', requireRole('hospital_admin', 'blood_bank_staff'), ctrl.lookupDonor);

// Staff-only routes
router.get('/', requireRole('blood_bank_staff'), ctrl.listDonors);
router.patch('/:id/approve', requireRole('blood_bank_staff'), ctrl.approveDonor);
router.patch('/:id/defer', requireRole('blood_bank_staff'), ctrl.deferDonor);
router.patch('/:id/notes', requireRole('blood_bank_staff'), ctrl.updateStaffNotes);
router.patch('/:id/rating', requireRole('blood_bank_staff'), ctrl.rateDonor);

// Restricted donor + staff profile & eligibility
router.get('/:id', requireRole('donor', 'blood_bank_staff'), ctrl.getDonor);
router.get('/:id/eligibility', requireRole('donor', 'blood_bank_staff'), ctrl.getEligibility);

// Health passport & medical visits
router.get('/:id/health-passport', requireRole('donor', 'blood_bank_staff', 'hospital_admin'), getHealthPassport);
router.get('/:id/visits', requireRole('donor', 'blood_bank_staff', 'hospital_admin'), ctrl.getDoctorVisits);
router.post('/:id/visits', requireRole('hospital_admin'), ctrl.addDoctorVisit);

module.exports = router;
