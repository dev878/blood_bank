require('dotenv').config();

async function testRegister() {
  try {
    const res = await fetch('http://localhost:3001/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'test_reg_debug_' + Date.now() + '@test.com',
        password: 'test123456',
        full_name: 'Debug Test User',
        phone: '9999999999',
        role: 'donor'
      })
    });
    const data = await res.json();
    console.log('Status:', res.status);
    console.log('Response:', JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Network error:', err.message);
  }
}

testRegister();
