const VALID_BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const VALID_ROLES = ['donor', 'blood_bank_staff', 'hospital_admin'];
const VALID_URGENCY_LEVELS = ['routine', 'urgent', 'critical'];
const VALID_DONATION_TYPES = ['voluntary', 'replacement'];
const VALID_DONOR_STATUSES = ['pending_review', 'eligible', 'deferred', 'inactive'];
const VALID_INVENTORY_STATUSES = [
  'available',
  'quarantine',
  'reserved',
  'dispatched',
  'expired',
  'discarded',
];
const VALID_COMPONENT_TYPES = ['Whole Blood', 'PRBC', 'Platelets', 'FFP'];
const COMPONENT_SHELF_LIFE_DAYS = {
  'Whole Blood': 35,
  PRBC: 42,
  Platelets: 5,
  FFP: 365,
};
const VALID_TTI_STATUSES = ['pending', 'cleared', 'reactive'];

const ABHA_REGEX = /^\d{2}-\d{4}-\d{4}-\d{4}$/;

/**
 * Parse a strictly positive integer ID (rejects "12abc", 0, negatives, NaN, floats).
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
 * Structural email validation without catastrophic backtracking.
 * @param {string} value
 * @returns {boolean}
 */
function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/**
 * Validate ABHA ID format (XX-XXXX-XXXX-XXXX).
 * @param {string} value
 * @returns {boolean}
 */
function isValidAbhaId(value) {
  return typeof value === 'string' && ABHA_REGEX.test(value.trim());
}

/**
 * Parse a finite numeric value without skipping 0 via truthiness.
 * Rejects empty strings, booleans, null, undefined, NaN, Infinity.
 * @param {unknown} value
 * @returns {number|null}
 */
function parseFiniteNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parse a YYYY-MM-DD or ISO date string safely.
 * Returns null if invalid.
 * @param {unknown} value
 * @returns {Date|null}
 */
function parseValidDate(value) {
  if (typeof value !== 'string' && !(value instanceof Date)) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Strictly parse a YYYY-MM-DD (or ISO YYYY-MM-DDTHH...) calendar date without rollover.
 * Rejects impossible calendar dates such as "2020-02-31" or "2021-02-29".
 * @param {unknown} value
 * @returns {Date|null} UTC midnight Date or null
 */
function parseCalendarDate(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  if (trimmed.includes('T') && Number.isNaN(new Date(trimmed).getTime())) {
    return null;
  }

  return utcDate;
}

/**
 * Format a Date as YYYY-MM-DD in UTC.
 * @param {Date} date
 * @returns {string}
 */
function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = {
  VALID_BLOOD_TYPES,
  VALID_ROLES,
  VALID_URGENCY_LEVELS,
  VALID_DONATION_TYPES,
  VALID_DONOR_STATUSES,
  VALID_INVENTORY_STATUSES,
  VALID_COMPONENT_TYPES,
  COMPONENT_SHELF_LIFE_DAYS,
  VALID_TTI_STATUSES,
  parsePositiveInt,
  clampLimit,
  isValidEmail,
  isValidAbhaId,
  parseFiniteNumber,
  parseValidDate,
  parseCalendarDate,
  toDateString,
};
