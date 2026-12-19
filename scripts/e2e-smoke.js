const BASE_ORIGIN = process.env.BASE_URL || 'http://localhost:10000';
const API_URL = `${BASE_ORIGIN}/api`;

async function request(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

async function run() {
  const rand = Math.floor(Math.random() * 900000) + 100000;
  const abhaDigits = String(rand);
  const abhaId = `12-${abhaDigits.slice(0, 4)}-${abhaDigits.slice(2, 6)}-${abhaDigits.slice(0, 4)}`;

  const healthRes = await fetch(`${BASE_ORIGIN}/health`);
  if (!healthRes.ok) {
    throw new Error(`/health returned ${healthRes.status}`);
  }
  console.log('Health check passed:', await healthRes.json());

  const admin = await request('POST', '/auth/register', {
    body: {
      email: `admin${rand}@cityhospital.com`,
      password: 'password123',
      full_name: 'Dr. Jane Doe',
      role: 'hospital_admin',
    },
  });
  const adminToken = admin.token;
  console.log('Admin registered:', admin.user.email);

  const hospitalRes = await request('POST', '/hospitals/register', {
    token: adminToken,
    body: {
      hospital_name: 'City General Hospital',
      registration_no: `REG-${rand}`,
      address: '123 Main St',
      city: 'Metropolis',
      state: 'NY',
      zip_code: '10001',
    },
  });
  console.log('Hospital profile created:', hospitalRes.hospital.hospital_name);

  const staff = await request('POST', '/auth/register', {
    body: {
      email: `staff${rand}@bloodbank.com`,
      password: 'password123',
      full_name: 'John Staff',
      role: 'blood_bank_staff',
      blood_bank_name: 'Central Blood Bank',
      blood_bank_address: '456 Plaza Ave',
    },
  });
  const staffToken = staff.token;
  console.log('Staff registered:', staff.user.email);

  const donorUser = await request('POST', '/auth/register', {
    body: {
      email: `donor${rand}@gmail.com`,
      password: 'password123',
      full_name: 'Alice Donor',
      role: 'donor',
      abha_id: abhaId,
    },
  });
  const donorToken = donorUser.token;

  const donorProfile = await request('POST', '/donors', {
    token: donorToken,
    body: {
      blood_type: 'O+',
      date_of_birth: '1990-01-01',
      gender: 'female',
    },
  });
  const donorId = donorProfile.donor.id;
  console.log('Donor profile created:', donorId);

  await request('POST', '/donors/me/screening', {
    token: donorToken,
    body: {
      answers: {
        weightOk: true,
        recentFeverOrInfection: false,
        recentSurgeryOrTattoo: false,
        onAntibioticsOrMeds: false,
        feelWellToday: true,
      },
    },
  });
  console.log('Pre-donation screening passed!');

  await request('PATCH', `/donors/${donorId}/approve`, { token: staffToken, body: {} });
  console.log('Donor approved!');

  const donation = await request('POST', '/donations', {
    token: staffToken,
    body: {
      donor_id: donorId,
      component_type: 'PRBC',
      units: 1,
      donation_type: 'voluntary',
      hemoglobin_reading: 13.5,
      tti_cleared: false,
    },
  });
  console.log('Donation recorded in quarantine:', donation.donation.id);

  await request('PATCH', `/inventory/${donation.inventory.id}/tti`, {
    token: staffToken,
    body: { result: 'cleared' },
  });
  console.log('Inventory TTI cleared:', donation.inventory.id);

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const createdReq = await request('POST', '/requests', {
    token: adminToken,
    body: {
      urgency: 'urgent',
      patient_name: 'Bob Patient',
      required_by: tomorrow,
      requests: [{ blood_group: 'O+', component_type: 'PRBC', units_required: 1 }],
    },
  });
  const reqId = createdReq.requests[0].id;
  console.log('Blood request created:', reqId);

  await request('PATCH', `/requests/${reqId}/reserve`, {
    token: staffToken,
    body: { units: 1, crossmatch_notes: 'IS + AHG negative' },
  });
  console.log('Cross-match reservation created!');

  const fulfilled = await request('PATCH', `/requests/${reqId}/fulfill`, {
    token: staffToken,
    body: { units_provided: 1 },
  });
  console.log('Request fulfilled. Status:', fulfilled.request.status);

  const dispatches = await request('GET', `/requests/${reqId}/dispatches`, { token: adminToken });
  console.log('Dispatches logged:', dispatches.dispatches.length);

  const notifications = await request('GET', '/notifications', { token: adminToken });
  console.log('Admin unread notifications:', notifications.unread_count);

  const demoStaff = await request('POST', '/auth/demo', {
    body: { role: 'blood_bank_staff' },
  });
  console.log('Demo sandbox verified:', demoStaff.user.email);

  console.log('ALL E2E SMOKE CHECKS PASSED');
}

run().catch((err) => {
  console.error('E2E smoke failed:', err.message);
  process.exit(1);
});
