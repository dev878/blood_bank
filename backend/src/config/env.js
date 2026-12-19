const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const INSECURE_PLACEHOLDERS = new Set([
  'dev_secret_change_me',
  'your_jwt_secret_here_change_in_production',
  'your_jwt_secret',
  'replace_with_32_plus_char_random_secret',
]);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://blood-bank-frontend-chi.vercel.app',
  'https://blood-bank-frontend-dev878s-projects.vercel.app',
];

const DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
];

const VERCEL_PREVIEW_RE = /^https:\/\/blood-bank-frontend-[a-z0-9-]+-dev878s-projects\.vercel\.app$/;

function resolveConnectionString() {
  const configured = (process.env.DATABASE_URL || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: DATABASE_URL must be configured when NODE_ENV=production.');
  }
  return 'postgresql://postgres:password@localhost:5432/bloodbridge';
}

function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || INSECURE_PLACEHOLDERS.has(configured) || configured.length < 16) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a strong secret (>= 16 chars) when NODE_ENV=production.'
      );
    }
    return configured;
  }
  return configured || 'dev_secret_local_only';
}

function getJwtExpiresIn() {
  return (process.env.JWT_EXPIRES_IN || '').trim() || '7d';
}

function getPort() {
  const parsed = Number(process.env.PORT);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 10000;
}

function getAllowedOrigins() {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origins = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of DEV_ALLOWED_ORIGINS) {
      origins.add(devOrigin);
    }
  }
  return origins;
}

function isOriginAllowed(origin) {
  if (!origin || typeof origin !== 'string') return false;
  if (getAllowedOrigins().has(origin)) return true;
  return VERCEL_PREVIEW_RE.test(origin);
}

function isDemoSandboxEnabled() {
  return (process.env.ENABLE_DEMO_SANDBOX || '').trim().toLowerCase() !== 'false';
}

function validateEnv() {
  resolveConnectionString();
  resolveJwtSecret();
}

module.exports = {
  INSECURE_PLACEHOLDERS,
  DEFAULT_ALLOWED_ORIGINS,
  DEV_ALLOWED_ORIGINS,
  resolveConnectionString,
  resolveJwtSecret,
  getJwtExpiresIn,
  getPort,
  getAllowedOrigins,
  isOriginAllowed,
  isDemoSandboxEnabled,
  get enableDemoSandbox() {
    return isDemoSandboxEnabled();
  },
  validateEnv,
};
