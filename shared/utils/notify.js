/**
 * notify.js — shared helper used by donor-service, inventory-service, and request-service
 * to fire-and-forget notifications to the notification-service over HTTP.
 */

const http = require('http');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

/**
 * Resolve internal service-to-service shared secret.
 * Never falls back to a hardcoded string in production.
 * @returns {string|null}
 */
function resolveInternalSecret() {
  const configured = (process.env.INTERNAL_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return null;
  return 'dev_internal_secret_local_only';
}

/**
 * @param {object} payload
 * @param {number|string} payload.user_id    - recipient user ID
 * @param {string}        payload.type       - notification type key (e.g. 'donor_approved')
 * @param {string}        [payload.title]    - short title
 * @param {string}        payload.message    - notification body
 * @param {object}        [payload.meta]     - any extra JSON data
 */
function notify(payload) {
  return new Promise((resolve) => {
    const internalSecret = resolveInternalSecret();
    if (!internalSecret) {
      console.warn('[notify] Skipping notification: INTERNAL_SECRET is not configured.');
      resolve();
      return;
    }

    const notificationUrl = `http://localhost:${process.env.NOTIFICATION_SERVICE_PORT || 3004}/api/notifications/send`;
    const body = JSON.stringify(payload);
    const url = new URL(notificationUrl);

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      timeout: 5000,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'x-internal-secret': internalSecret,
      },
    };

    const req = http.request(options, (res) => {
      res.resume();
      resolve();
    });

    req.on('timeout', () => {
      req.destroy();
      console.warn('[notify] Request to notification-service timed out');
      resolve();
    });

    req.on('error', (err) => {
      // Non-blocking — log but do NOT crash the calling service
      console.warn('[notify] Could not reach notification-service:', err.message);
      resolve();
    });

    req.write(body);
    req.end();
  });
}

module.exports = notify;
module.exports.resolveInternalSecret = resolveInternalSecret;
