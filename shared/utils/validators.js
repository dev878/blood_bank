/**
 * Shared validation helpers across BloodBridge microservices.
 */

const VALID_BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const VALID_ROLES = ['donor', 'blood_bank_staff', 'hospital_admin'];

/**
 * Parse a strictly positive integer ID (rejects "12abc", 0, negatives, NaN).
 * @param {string|number|undefined|null} value
 * @returns {number|null}
 */
function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Clamp pagination limit to safe inclusive bounds.
 * @param {string|number|undefined|null} value
 * @param {number} [fallback=50]
 * @param {number} [max=100]
 * @returns {number}
 */
function clampLimit(value, fallback = 50, max = 100) {
  const parsed = parsePositiveInt(value);
  if (parsed === null) return fallback;
  return Math.min(parsed, max);
}

/**
 * Basic structural email validation without catastrophic backtracking.
 * @param {string} value
 * @returns {boolean}
 */
function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

module.exports = {
  VALID_BLOOD_TYPES,
  VALID_ROLES,
  parsePositiveInt,
  clampLimit,
  isValidEmail,
};
