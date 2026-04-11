require('dotenv').config();
const jwt = require('jsonwebtoken');

const hospitalToken = jwt.sign({id:13, role:'hospital_admin'}, process.env.JWT_SECRET || 'dev_secret_change_me');
const staffToken = jwt.sign({id:12, role:'blood_bank_staff'}, process.env.JWT_SECRET || 'dev_secret_change_me');

async function testFulfillment() {
  try {
    console.log("1. Creating Hospital Request for 1 unit of A+...");
    let reqStart = await fetch('http://localhost:3003/api/requests', {
      method: 'POST',
      body: JSON.stringify({
        urgency: 'critical', patient_name: 'Test Patient', diagnosis: 'Testing', required_by: '2026-05-01',
        requests: [{ blood_group: 'A+', units_required: 1 }]
      }),
      headers:{'Authorization':'Bearer ' + hospitalToken, 'Content-Type': 'application/json'}
    });
    let result = await reqStart.json();
    console.log(result);

    const requestId = result.requests[0].id;
    
    console.log("\n2. Staff fulfilling the request...");
    let reqFulfill = await fetch(`http://localhost:3003/api/requests/${requestId}/fulfill`, {
      method: 'PATCH',
      body: JSON.stringify({ units_provided: 1 }),
      headers:{'Authorization':'Bearer ' + staffToken, 'Content-Type': 'application/json'}
    });
    let resultFulfill = await reqFulfill.json();
    console.log(resultFulfill);
    
  } catch (err) {
    console.error(err);
  }
}

testFulfillment();
