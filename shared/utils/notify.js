/**
 * notify.js — shared helper used by donor-service, inventory-service, and request-service
 * to fire-and-forget notifications to the notification-service over HTTP.
 *
 * Usage:
 *   const notify = require('../../../../shared/utils/notify');
 *   await notify({ user_id, type, title, message, meta });
 */

const http = require('http');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const NOTIFICATION_URL = `http://localhost:${process.env.NOTIFICATION_SERVICE_PORT || 3004}/api/notifications/send`;
const INTERNAL_SECRET = process.env.INTERNAL_SECRET || 'bloodbridge-internal-secret';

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
    const body = JSON.stringify(payload);

    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'x-internal-secret': INTERNAL_SECRET,
      },
    };

    const url = new URL(NOTIFICATION_URL);
    options.hostname = url.hostname;
    options.port = url.port;
    options.path = url.pathname;

    const req = http.request(options, (res) => {
      res.resume(); // drain the response and resolve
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
