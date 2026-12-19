/**
 * Safe UTC clinical date formatting — prevents -1 day timezone shift on YYYY-MM-DD values.
 */
export function parseClinicalDateUtc(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const [, y, m, d] = ymd;
    const utc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    return Number.isNaN(utc.getTime()) ? null : utc;
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatClinicalDate(dateStr, options = {}) {
  const date = parseClinicalDateUtc(dateStr);
  if (!date) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: options.longMonth ? 'long' : 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatClinicalDateTime(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysSinceClinicalDate(dateStr) {
  const date = parseClinicalDateUtc(dateStr);
  if (!date) return Infinity;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((todayUtc - date.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatCountdown(targetDateStr, nowMs = Date.now()) {
  if (!targetDateStr) {
    return { expired: false, totalMs: 0, label: 'No deadline', urgent: false };
  }
  const targetMs = new Date(targetDateStr).getTime();
  if (Number.isNaN(targetMs)) {
    return { expired: false, totalMs: 0, label: '—', urgent: false };
  }

  const diffMs = targetMs - nowMs;
  const expired = diffMs <= 0;
  const absMs = Math.abs(diffMs);

  const totalMinutes = Math.floor(absMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let span = '';
  if (days > 0) {
    span = `${days}d ${hours}h`;
  } else if (hours > 0) {
    span = `${hours}h ${minutes}m`;
  } else {
    span = `${Math.max(1, minutes)}m`;
  }

  return {
    expired,
    totalMs: diffMs,
    urgent: !expired && diffMs <= 4 * 60 * 60 * 1000,
    label: expired ? `Overdue by ${span}` : `${span} left`,
  };
}
