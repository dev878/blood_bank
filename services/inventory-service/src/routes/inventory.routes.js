const express = require('express');
const router = express.Router();
const { listInventory, getAvailability, getInventoryItem } = require('../controllers/inventory.controller');
const { verifyToken, requireRole } = require('../../../../shared/middleware/auth.middleware');

router.use(verifyToken);

router.get('/', requireRole('blood_bank_staff'), listInventory);
router.get('/availability', requireRole('blood_bank_staff', 'hospital_admin'), getAvailability);
router.get('/:id', requireRole('blood_bank_staff'), getInventoryItem);

module.exports = router;
