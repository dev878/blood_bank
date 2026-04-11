const express = require('express');
const router = express.Router();
const { listInventory, getAvailability, getInventoryItem } = require('../controllers/inventory.controller');
const { getExpiringInventory, discardInventory, getWastageLog } = require('../controllers/expiry.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

router.use(verifyToken);

router.get('/', requireRole('blood_bank_staff'), listInventory);
router.get('/expiring', requireRole('blood_bank_staff'), getExpiringInventory);
router.get('/wastage', requireRole('blood_bank_staff'), getWastageLog);
router.get('/availability', requireRole('blood_bank_staff', 'hospital_admin'), getAvailability);
router.get('/:id', requireRole('blood_bank_staff'), getInventoryItem);
router.patch('/:id/discard', requireRole('blood_bank_staff'), discardInventory);

module.exports = router;
