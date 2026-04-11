require('dotenv').config();
const jwt = require('jsonwebtoken');
const t = jwt.sign({id:11, role:'blood_bank_staff'}, process.env.JWT_SECRET || 'dev_secret_change_me');
fetch('http://localhost:3002/api/donations', {
  method: 'POST',
  body: JSON.stringify({
    donor_id: 3, 
    units: 1, 
    donation_type: 'voluntary',
    hemoglobin_reading: 13.9,
    staff_notes: 'bb'
  }),
  headers:{'Authorization':'Bearer '+t, 'Content-Type': 'application/json'}
}).then(r=>r.json()).then(r => console.log(JSON.stringify(r))).catch(console.error);
