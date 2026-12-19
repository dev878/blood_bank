const express = require('express');
const ctrl = require('./inventory.controller');
const expiryCtrl = require('./expiry.controller');
const { verifyToken, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(verifyToken);

router.get('/', requireRole('blood_bank_staff'), ctrl.listInventory);
router.get('/expiring', requireRole('blood_bank_staff'), expiryCtrl.getExpiringInventory);
router.get('/wastage', requireRole('blood_bank_staff'), expiryCtrl.getWastageLog);
router.get('/availability', requireRole('blood_bank_staff', 'hospital_admin'), ctrl.getAvailability);
router.get('/:id', requireRole('blood_bank_staff'), ctrl.getInventoryItem);
router.patch('/:id/tti', requireRole('blood_bank_staff'), ctrl.updateTtiStatus);
router.patch('/:id/discard', requireRole('blood_bank_staff'), expiryCtrl.discardInventory);

module.exports = router;
