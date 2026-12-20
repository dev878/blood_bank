const express = require('express');
const cors = require('cors');
const { pool } = require('./config/db');
const { isOriginAllowed } = require('./config/env');
const AppError = require('./errors/AppError');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const donorRoutes = require('./modules/donors/donor.routes');
const donationRoutes = require('./modules/donations/donation.routes');
const inventoryRoutes = require('./modules/inventory/inventory.routes');
const hospitalRoutes = require('./modules/hospitals/hospital.routes');
const requestRoutes = require('./modules/requests/request.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');

function applySecurityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  next();
}

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(applySecurityHeaders);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(new AppError(403, 'Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      return res.status(200).json({
        status: 'ok',
        service: 'bloodbridge-backend',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const msg = String(err && err.message ? err.message : '');
      const dbErrorCode =
        (err && err.code) ||
        (/does not support ssl/i.test(msg)
          ? 'SSL_UNSUPPORTED'
          : /timeout/i.test(msg)
          ? 'TIMEOUT'
          : /terminated|closed/i.test(msg)
          ? 'CONNECTION_TERMINATED'
          : 'DB_CONNECT_ERROR');
      return res.status(503).json({
        status: 'degraded',
        service: 'bloodbridge-backend',
        database: 'disconnected',
        db_error_code: dbErrorCode,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/donors', donorRoutes);
  app.use('/api/donations', donationRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/hospitals', hospitalRoutes);
  app.use('/api/requests', requestRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp, applySecurityHeaders };
