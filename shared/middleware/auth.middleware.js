/**
 * Authentication middleware — JWT verification and role-based access control.
 * Used by all microservices.
 */

const jwt = require('jsonwebtoken');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const INSECURE_PLACEHOLDERS = new Set([
  'dev_secret_change_me',
  'your_jwt_secret_here_change_in_production',
  'your_jwt_secret',
]);

/**
 * Resolve JWT signing/verification secret safely.
 * Fails closed in production if missing or left as a known placeholder.
 * @returns {string}
 */
function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!configured || INSECURE_PLACEHOLDERS.has(configured) || configured.length < 16) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a strong secret (>= 16 chars) when NODE_ENV=production.'
      );
    }
    return configured;
  }

  return configured || 'dev_secret_local_only';
}

const JWT_SECRET = resolveJwtSecret();

/**
 * Verify JWT token from Authorization header.
 * Attaches decoded user to req.user.
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
}

/**
 * Role-based access control middleware factory.
 * Accepts variadic roles — requireRole('donor', 'blood_bank_staff') allows either role.
 * @param  {...string} roles - Allowed roles
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden. Insufficient permissions.',
      });
    }

    next();
  };
}

module.exports = { verifyToken, requireRole, JWT_SECRET, resolveJwtSecret };
