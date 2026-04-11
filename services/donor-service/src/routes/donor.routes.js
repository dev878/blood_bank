const express = require('express');
const router = express.Router();
const {
  createDonor,
  getDonor,
  getMyDonorProfile,
  listDonors,
  getEligibility,
  approveDonor,
  deferDonor,
  updateStaffNotes,
  rateDonor,
  addDoctorVisit,
} = require('../controllers/donor.controller');
const { getHealthPassport } = require('../controllers/health-passport.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

// All donor routes require authentication
router.use(verifyToken);

// Donor self-service
router.post('/', requireRole('donor'), createDonor);
router.get('/me', requireRole('donor'), getMyDonorProfile);

// Staff-only routes
router.get('/', requireRole('blood_bank_staff'), listDonors);
router.patch('/:id/approve', requireRole('blood_bank_staff'), approveDonor);
router.patch('/:id/defer', requireRole('blood_bank_staff'), deferDonor);
router.patch('/:id/notes', requireRole('blood_bank_staff'), updateStaffNotes);

// Shared routes (donor sees own, staff sees any)
router.get('/:id', requireRole('donor', 'blood_bank_staff', 'hospital_admin'), getDonor);
router.get('/:id/eligibility', requireRole('donor', 'blood_bank_staff', 'hospital_admin'), getEligibility);
router.get('/:id/health-passport', requireRole('donor', 'blood_bank_staff', 'hospital_admin'), getHealthPassport);

// New Medical & Rating features
router.patch('/:id/rating', requireRole('blood_bank_staff', 'hospital_admin'), rateDonor);
router.post('/:id/visits', requireRole('hospital_admin'), addDoctorVisit);

module.exports = router;
