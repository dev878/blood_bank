const axios = require('axios');

async function run() {
  const DONOR_URL = 'http://localhost:3001/api';
  const INVENTORY_URL = 'http://localhost:3002/api';
  const REQUEST_URL = 'http://localhost:3003/api';
  const NOTIFICATION_URL = 'http://localhost:3004/api';

  const rand = Math.floor(Math.random() * 100000);

  try {
    console.log('--- Registering Hospital Admin ---');
    const admin = await axios.post(`${DONOR_URL}/auth/register`, {
      email: `admin${rand}@cityhospital.com`,
      password: 'password123',
      full_name: 'Dr. Jane Doe',
      role: 'hospital_admin'
    });
    console.log('Admin registered:', admin.data.user.email);
    const adminToken = admin.data.token;

    console.log('--- Registering Hospital Profile ---');
    const hospital = await axios.post(`${REQUEST_URL}/hospitals/register`, {
      hospital_name: 'City General Hospital',
      registration_no: 'REG-123',
      address: '123 Main St',
      city: 'Metropolis',
      state: 'NY',
      zip_code: '10001'
    }, { headers: { Authorization: `Bearer ${adminToken}` } });
    console.log('Hospital profile created:', hospital.data.hospital_name);

    console.log('--- Registering Staff User ---');
    const staff = await axios.post(`${DONOR_URL}/auth/register`, {
      email: `staff${rand}@bloodbank.com`,
      password: 'password123',
      full_name: 'John Staff',
      role: 'blood_bank_staff'
    });
    console.log('Staff registered:', staff.data.user.email);
    const staffToken = staff.data.token;

    console.log('--- Registering Donor ---');
    const donorUser = await axios.post(`${DONOR_URL}/auth/register`, {
      email: `donor${rand}@gmail.com`,
      password: 'password123',
      full_name: 'Alice Donor',
      role: 'donor'
    });
    const donorToken = donorUser.data.token;
    
    const donorProfile = await axios.post(`${DONOR_URL}/donors`, {
      blood_type: 'O+',
      date_of_birth: '1990-01-01',
      gender: 'female'
    }, { headers: { Authorization: `Bearer ${donorToken}` } });
    console.log('Donor profile created:', donorProfile.data.donor.blood_type);

    console.log('--- Approving Donor ---');
    await axios.patch(`${DONOR_URL}/donors/${donorProfile.data.donor.id}/approve`, {}, {
      headers: { Authorization: `Bearer ${staffToken}` }
    });
    console.log('Donor approved!');

    console.log('--- Recording Donation ---');
    const donation = await axios.post(`${INVENTORY_URL}/donations`, {
      donor_id: donorProfile.data.donor.id,
      units: 2,
      donation_type: 'voluntary',
      hemoglobin_reading: 13.5
    }, { headers: { Authorization: `Bearer ${staffToken}` } });
    console.log('Donation recorded. Next eligible date:', donation.data.donation.donation_date);

    console.log('--- Creating Blood Request ---');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const request = await axios.post(`${REQUEST_URL}/requests`, {
      urgency: 'urgent',
      patient_name: 'Bob Patient',
      required_by: tomorrow.toISOString(),
      requests: [{ blood_group: 'O+', units_required: 1 }]
    }, { headers: { Authorization: `Bearer ${adminToken}` } });
    console.log('Request created with IDs:', request.data.requests.map(r => r.id));
    const reqId = request.data.requests[0].id;

    console.log('--- Fulfilling Blood Request ---');
    const fulfill = await axios.patch(`${REQUEST_URL}/requests/${reqId}/fulfill`, {
      units_provided: 1
    }, { headers: { Authorization: `Bearer ${staffToken}` } });
    console.log('Request fulfilled. Status:', fulfill.data.status);

    console.log('--- Checking Notifications ---');
    const notifications = await axios.get(`${NOTIFICATION_URL}/notifications`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    console.log('Admin notifications count:', notifications.data.unread_count);

    console.log('✅ ALL E2E PATHS EXECUTED FLAWLESSLY');

  } catch (err) {
    if (err.response) {
      console.error('API Error:', err.response.status, err.response.data);
      console.error('Response URL:', err.response.config.url);
      console.error('Response Method:', err.response.config.method);
    } else {
      console.error('Runtime Error:', err.stack);
    }
  }
}

run();
