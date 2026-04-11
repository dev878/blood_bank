const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const hospitalRoutes = require('./routes/hospital.routes');
const requestRoutes = require('./routes/request.routes');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/hospitals', hospitalRoutes);
app.use('/api/requests', requestRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.REQUEST_SERVICE_PORT || 3003;
app.listen(PORT, () => {
  console.log(`Request service running on port ${PORT}`);
});
// Nodemon trigger
