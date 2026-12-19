const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const hospitalRoutes = require('./routes/hospital.routes');
const requestRoutes = require('./routes/request.routes');

const app = express();
const PORT = process.env.REQUEST_SERVICE_PORT || 3003;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.use('/api/hospitals', hospitalRoutes);
app.use('/api/requests', requestRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'request-service', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Request service running on port ${PORT}`);
  });
}

module.exports = app;
