// All dates in this app are calendar dates (no time of day).
// They are stored as UTC midnight so that a date never shifts with the server's time zone.

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Parses "YYYY-MM-DD" into a Date at UTC midnight. Returns null when invalid (e.g. 2026-02-30). */
function parseDateOnly(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value.trim())) return null;
  const str = value.trim();
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date;
}

/** Date -> "YYYY-MM-DD" (UTC). */
function toDateKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

/** Number of calendar days from start to end, counting both dates. */
function inclusiveDayCount(start, end) {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

module.exports = { DAY_MS, parseDateOnly, toDateKey, inclusiveDayCount, addDays };
