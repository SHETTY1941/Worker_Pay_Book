let locale = 'en-IN';

/** Called by I18nProvider when the language changes. */
export function setFormatLocale(lang) {
  locale = lang === 'te' ? 'te-IN' : 'en-IN';
}

const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹15,000 or ₹333.33. Amounts always use English digits, in both languages. */
export function formatINR(value) {
  const n = Number(value) || 0;
  return Number.isInteger(Math.round(n * 100) / 100) ? inrWhole.format(n) : inrPaise.format(n);
}

/** 28 or 2.5 */
export function formatDays(value) {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Calendar dates are stored as UTC midnight, so they are formatted in UTC. */
export function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).length === 10 ? `${value}T00:00:00Z` : value);
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function weekdayOf(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'long', timeZone: 'UTC' });
}

/** "YYYY-MM-DD" for a date input, from a stored date value. */
export function toInputDate(value) {
  return value ? String(value).slice(0, 10) : '';
}

/** Today's local date as "YYYY-MM-DD". */
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function firstOfMonthISO() {
  return `${todayISO().slice(0, 8)}01`;
}

/** "YYYY-MM-DD" + n days. */
export function addDaysISO(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const SETTLEMENT = {
  CONTRACTOR_PAYS: { key: 'settlement.contractorPays', tone: 'positive' },
  WORKER_OWES: { key: 'settlement.workerOwes', tone: 'negative' },
  SETTLED: { key: 'settlement.settled', tone: 'neutral' },
};

// Home help reads "You Pay" / "They Owe You" instead of contractor wording.
const SETTLEMENT_HOME = {
  CONTRACTOR_PAYS: { key: 'settlement.youPay', tone: 'positive' },
  WORKER_OWES: { key: 'settlement.theyOwe', tone: 'negative' },
  SETTLED: { key: 'settlement.settled', tone: 'neutral' },
};

export function settlementOf(result) {
  return (result?.group === 'HOME' ? SETTLEMENT_HOME : SETTLEMENT)[result?.settlementStatus] || SETTLEMENT.SETTLED;
}
