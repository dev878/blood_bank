const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });

const authRoutes = require('./routes/auth.routes');
const donorRoutes = require('./routes/donor.routes');

const app = express();
const PORT = process.env.DONOR_SERVICE_PORT || 3001;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/donors', donorRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'donor-service', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Donor service running on port ${PORT}`);
  });
}

module.exports = app;
