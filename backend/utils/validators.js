const mongoose = require('mongoose');
const { parseDateOnly } = require('./dates');
const { MAX_RUPEES, hasAtMostTwoDecimals } = require('./money');
const { ENTRY_TYPES, LEAVE_DURATIONS, PAYMENT_METHODS, PAY_TYPES, CATEGORIES, CUSTOM_CATEGORIES, groupOf } = require('./constants');

const MAX_QUANTITY = 10000;
const MAX_PERIOD_DAYS = 1830; // about 5 years
const MAX_UNIT_RATE = 100000;

/** A quantity such as 1.5 (litres) or 25 (clothes): positive, at most 2 decimals. */
function parseQuantity(raw, label, { allowZero = false } = {}) {
  const num = typeof raw === 'string' ? Number(raw.trim()) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) return { error: `${label} must be a number.` };
  if (allowZero ? num < 0 : num <= 0) return { error: `${label} must be ${allowZero ? 'zero or more' : 'greater than zero'}.` };
  if (!hasAtMostTwoDecimals(num)) return { error: `${label} can have at most 2 decimal places.` };
  if (num > MAX_QUANTITY) return { error: `${label} is too large.` };
  return { value: num };
}

// The fields that belong to each pay type; all others are cleared when it is chosen.
const PAY_FIELDS = {
  MONTHLY: ['monthlySalary'],
  DAILY: ['dailyRate'],
  PER_UNIT: ['unitName', 'unitRate', 'dailyQuantity'],
  PER_TASK: ['taskName', 'taskRate'],
};
const ALL_PAY_FIELDS = Object.values(PAY_FIELDS).flat();
const CLEARED = { monthlySalary: null, dailyRate: null, unitName: '', unitRate: null, dailyQuantity: null, taskName: '', taskRate: null };

const MAX_NAME = 100;
const MAX_REASON = 200;
const MAX_ATTENDANCE_ROWS = 500;
// Indian mobile number: optional +91 / 91 / 0 prefix, then 10 digits starting with 6-9.
const PHONE_RE = /^(?:\+91|91|0)?([6-9]\d{9})$/;

const isObjectId = (id) => mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const done = (value, errors) => ({ value, errors: Object.keys(errors).length ? errors : null });

/** Parses a rupee amount. Returns { value } or { error }. */
function parseAmount(raw, label, { allowZero = false } = {}) {
  const num = typeof raw === 'string' ? Number(raw.trim()) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) return { error: `${label} must be a number.` };
  if (allowZero ? num < 0 : num <= 0) return { error: `${label} must be ${allowZero ? 'zero or more' : 'greater than zero'}.` };
  if (!hasAtMostTwoDecimals(num)) return { error: `${label} can have at most 2 decimal places.` };
  if (num > MAX_RUPEES) return { error: `${label} cannot be more than ₹1,00,00,000.` };
  return { value: num };
}

function parseText(raw, label, { required, max }) {
  if (isBlank(raw)) return required ? { error: `${label} is required.` } : { value: '' };
  if (typeof raw !== 'string') return { error: `${label} must be text.` };
  const value = raw.trim().replace(/\s+/g, ' ');
  if (value.length > max) return { error: `${label} must be ${max} characters or fewer.` };
  return { value };
}

function parsePhone(raw) {
  if (isBlank(raw)) return { value: '' };
  if (typeof raw !== 'string' && typeof raw !== 'number') return { error: 'Phone number must be text.' };
  const match = String(raw).replace(/[\s-]/g, '').match(PHONE_RE);
  if (!match) return { error: 'Enter a valid 10-digit mobile number (for example 9876543210).' };
  return { value: match[1] };
}

/** Leave input: 'FULL' | 'HALF' | 'NONE', or true/false from older clients. */
function parseLeave(raw) {
  if (raw === true || raw === 'true' || raw === 'FULL') return LEAVE_DURATIONS.FULL;
  if (raw === 'HALF') return LEAVE_DURATIONS.HALF;
  return null;
}

/**
 * Worker input. With partial=true only provided fields are checked (for updates);
 * `existing` supplies the current pay type and category when an update does not send them.
 */
function validateWorker(body = {}, { partial = false, existing = null } = {}) {
  const errors = {};
  const value = {};
  const check = (field, result) => {
    if (result.error) errors[field] = result.error;
    else value[field] = result.value;
  };

  // Category decides the group (Work / Home); home help does not need a village.
  let category = (existing && existing.category) || 'LABOUR';
  if (body.category !== undefined) {
    if (!Object.keys(CATEGORIES).includes(body.category)) errors.category = 'Choose a category.';
    else category = body.category;
  }
  if (!partial || body.category !== undefined) value.category = category;
  const group = groupOf(category);
  if (CUSTOM_CATEGORIES.includes(category) && (!partial || body.category !== undefined || body.categoryLabel !== undefined)) {
    check('categoryLabel', parseText(body.categoryLabel, 'Kind of worker', { required: true, max: 40 }));
  }

  if (!partial || body.name !== undefined) check('name', parseText(body.name, 'Worker name', { required: true, max: MAX_NAME }));
  if (!partial || body.village !== undefined) {
    check('village', parseText(body.village, 'Village', { required: group === 'WORK', max: MAX_NAME }));
  } else if (body.category !== undefined && group === 'WORK' && existing && !existing.village) {
    errors.village = 'Village is required.';
  }
  if (!partial || body.phone !== undefined) check('phone', parsePhone(body.phone));

  let payType = (existing && existing.payType) || 'MONTHLY';
  if (body.payType !== undefined) {
    if (!Object.values(PAY_TYPES).includes(body.payType)) errors.payType = 'Choose how this worker is paid.';
    else payType = body.payType;
  }
  const payTypeChanged = body.payType !== undefined && (!existing || existing.payType !== payType);
  const fields = PAY_FIELDS[payType] || PAY_FIELDS.MONTHLY;
  const mustCheckAll = !partial || payTypeChanged;

  for (const field of fields) {
    if (!mustCheckAll && body[field] === undefined) continue;
    const raw = body[field];
    if (field === 'unitName') check(field, parseText(raw, 'Unit', { required: true, max: 20 }));
    else if (field === 'taskName') check(field, parseText(raw, 'What is counted', { required: true, max: 30 }));
    else if (field === 'dailyQuantity') {
      if (isBlank(raw)) value[field] = 0;
      else check(field, parseQuantity(raw, 'Usual quantity per day', { allowZero: true }));
    } else {
      const label = { monthlySalary: 'Monthly salary', dailyRate: 'Daily rate', unitRate: 'Price per unit', taskRate: 'Price per piece' }[field];
      if (isBlank(raw)) errors[field] = `${label} is required.`;
      else {
        const parsed = parseAmount(raw, label);
        if (!parsed.error && field === 'unitRate' && parsed.value > MAX_UNIT_RATE) errors[field] = `${label} is too large.`;
        else check(field, parsed);
      }
    }
  }

  if (!errors.payType && (!partial || payTypeChanged)) {
    value.payType = payType;
    for (const field of ALL_PAY_FIELDS) if (!fields.includes(field)) value[field] = CLEARED[field];
  }

  return { value, errors: Object.keys(errors).length ? errors : null };
}

/**
 * Add Entry form: { date, leave, reason, amount, extraPay }.
 * Leave, money taken and extra pay are independent; at least one must be present.
 */
function validateNewEntry(body = {}) {
  const errors = {};
  const date = parseDateOnly(body.date);
  if (isBlank(body.date)) errors.date = 'Date is required.';
  else if (!date) errors.date = 'Enter a valid date.';

  const leave = parseLeave(body.leave);
  const reason = parseText(body.reason, 'Reason', { required: false, max: MAX_REASON });
  if (reason.error) errors.reason = reason.error;

  let amount = null;
  if (!isBlank(body.amount)) {
    const parsed = parseAmount(body.amount, 'Amount');
    if (parsed.error) errors.amount = parsed.error;
    else amount = parsed.value;
  }
  let extraPay = null;
  if (!isBlank(body.extraPay)) {
    const parsed = parseAmount(body.extraPay, 'Extra pay');
    if (parsed.error) errors.extraPay = parsed.error;
    else extraPay = parsed.value;
  }
  let quantity = null;
  if (!isBlank(body.quantity)) {
    const parsed = parseQuantity(body.quantity, 'Quantity');
    if (parsed.error) errors.quantity = parsed.error;
    else quantity = parsed.value;
  }

  if (!leave && isBlank(body.amount) && isBlank(body.extraPay) && isBlank(body.quantity)) {
    errors.entry = 'Mark leave, enter a quantity, money taken or extra pay, or a combination.';
  }

  if (Object.keys(errors).length) return { value: null, errors };
  return { value: { date, leave, reason: reason.value, amount, extraPay, quantity }, errors: null };
}

/**
 * Turns a validated Add Entry form into independent WorkEntry documents.
 * A quantity becomes QUANTITY (per-unit workers) or TASK (per-task workers).
 */
function buildEntryDocs(workerId, { date, leave, reason, amount, extraPay, quantity }, payType = 'MONTHLY') {
  const docs = [];
  if (leave) docs.push({ workerId, date, type: ENTRY_TYPES.LEAVE, leaveDuration: leave, reason, amount: null });
  if (quantity !== null && quantity !== undefined) {
    docs.push({ workerId, date, type: payType === 'PER_TASK' ? ENTRY_TYPES.TASK : ENTRY_TYPES.QUANTITY, reason, quantity, amount: null });
  }
  if (amount !== null && amount !== undefined) docs.push({ workerId, date, type: ENTRY_TYPES.MONEY_TAKEN, reason, amount });
  if (extraPay !== null && extraPay !== undefined) docs.push({ workerId, date, type: ENTRY_TYPES.EXTRA_PAY, reason, amount: extraPay });
  return docs;
}

/** Quantities only make sense for per-unit and per-task workers. */
function quantityAllowed(payType) {
  return payType === 'PER_UNIT' || payType === 'PER_TASK';
}

/** Edit of ONE existing entry. Fields not sent keep their current value. */
function validateEntryUpdate(body = {}, existing) {
  const errors = {};
  const update = {};

  let type = existing.type;
  if (body.type !== undefined) {
    if (!Object.values(ENTRY_TYPES).includes(body.type)) errors.type = 'Unknown entry type.';
    else type = body.type;
  }
  update.type = type;

  if (body.date !== undefined) {
    const date = parseDateOnly(body.date);
    if (!date) errors.date = isBlank(body.date) ? 'Date is required.' : 'Enter a valid date.';
    else update.date = date;
  }

  if (body.reason !== undefined) {
    const reason = parseText(body.reason, 'Reason', { required: false, max: MAX_REASON });
    if (reason.error) errors.reason = reason.error;
    else update.reason = reason.value;
  }

  if (type === ENTRY_TYPES.QUANTITY || type === ENTRY_TYPES.TASK) {
    update.amount = null;
    update.leaveDuration = null;
    const raw = body.quantity !== undefined ? body.quantity : existing.quantity;
    if (isBlank(raw)) errors.quantity = 'Quantity is required.';
    else {
      const parsed = parseQuantity(raw, 'Quantity');
      if (parsed.error) errors.quantity = parsed.error;
      else update.quantity = parsed.value;
    }
    return done(update, errors);
  }
  update.quantity = null;

  if (type === ENTRY_TYPES.LEAVE) {
    update.amount = null;
    if (body.leaveDuration !== undefined) {
      if (!Object.values(LEAVE_DURATIONS).includes(body.leaveDuration)) errors.leaveDuration = 'Leave must be FULL or HALF.';
      else update.leaveDuration = body.leaveDuration;
    } else {
      update.leaveDuration = existing.leaveDuration || LEAVE_DURATIONS.FULL;
    }
  } else {
    update.leaveDuration = null;
    const raw = body.amount !== undefined ? body.amount : existing.amount;
    if (isBlank(raw)) errors.amount = 'Amount is required.';
    else {
      const parsed = parseAmount(raw, 'Amount');
      if (parsed.error) errors.amount = parsed.error;
      else update.amount = parsed.value;
    }
  }

  return done(update, errors);
}

/** { startDate, endDate } ("YYYY-MM-DD", inclusive). */
function validateDateRange(body = {}) {
  const errors = {};
  const start = parseDateOnly(body.startDate);
  const end = parseDateOnly(body.endDate);
  if (isBlank(body.startDate)) errors.startDate = 'Start date is required.';
  else if (!start) errors.startDate = 'Enter a valid start date.';
  if (isBlank(body.endDate)) errors.endDate = 'End date is required.';
  else if (!end) errors.endDate = 'Enter a valid end date.';
  if (start && end && end < start) errors.endDate = 'End date cannot be earlier than start date.';
  else if (start && end && (end - start) / 86400000 + 1 > MAX_PERIOD_DAYS) {
    errors.endDate = 'A calculation can cover at most 5 years. Choose a shorter period.';
  }
  return done({ start, end }, errors);
}

/** Mark-as-paid form: { amount, paidOn, method, note }. */
function validatePayment(body = {}) {
  const errors = {};
  const value = {};
  if (isBlank(body.amount)) errors.amount = 'Amount is required (enter 0 if nothing was paid).';
  else {
    const parsed = parseAmount(body.amount, 'Amount', { allowZero: true });
    if (parsed.error) errors.amount = parsed.error;
    else value.amount = parsed.value;
  }
  const paidOn = parseDateOnly(body.paidOn);
  if (!paidOn) errors.paidOn = isBlank(body.paidOn) ? 'Payment date is required.' : 'Enter a valid date.';
  else value.paidOn = paidOn;
  if (!PAYMENT_METHODS.includes(body.method)) errors.method = 'Choose cash, UPI or bank transfer.';
  else value.method = body.method;
  const note = parseText(body.note, 'Note', { required: false, max: MAX_REASON });
  if (note.error) errors.note = note.error;
  else value.note = note.value;
  return done(value, errors);
}

/** Daily attendance: { date, items: [{ workerId, leave, amount, reason }] }. */
function validateAttendance(body = {}) {
  const errors = {};
  const date = parseDateOnly(body.date);
  if (!date) errors.date = isBlank(body.date) ? 'Date is required.' : 'Enter a valid date.';
  if (!Array.isArray(body.items)) errors.items = 'Items must be a list.';
  else if (body.items.length > MAX_ATTENDANCE_ROWS) errors.items = `At most ${MAX_ATTENDANCE_ROWS} rows at once.`;

  const items = [];
  const seen = new Set();
  (Array.isArray(body.items) ? body.items : []).forEach((row, i) => {
    if (!row || !isObjectId(row.workerId)) {
      errors[`items.${i}`] = 'Invalid worker.';
      return;
    }
    if (seen.has(String(row.workerId))) {
      errors[`items.${i}`] = 'The same worker appears twice.';
      return;
    }
    seen.add(String(row.workerId));
    const leave = parseLeave(row.leave);
    let amount = null;
    if (!isBlank(row.amount)) {
      const parsed = parseAmount(row.amount, 'Amount');
      if (parsed.error) {
        errors[`items.${i}.amount`] = parsed.error;
        return;
      }
      amount = parsed.value;
    }
    let quantity = null;
    if (!isBlank(row.quantity)) {
      const parsed = parseQuantity(row.quantity, 'Quantity');
      if (parsed.error) {
        errors[`items.${i}.quantity`] = parsed.error;
        return;
      }
      quantity = parsed.value;
    }
    const reason = parseText(row.reason, 'Reason', { required: false, max: MAX_REASON });
    if (reason.error) {
      errors[`items.${i}.reason`] = reason.error;
      return;
    }
    if (leave || amount !== null || quantity !== null) items.push({ workerId: String(row.workerId), leave, amount, quantity, reason: reason.value });
  });

  if (!Object.keys(errors).length && !items.length) errors.items = 'Nothing to save: mark leave, a quantity or money taken for at least one worker.';
  return done({ date, items }, errors);
}

const USERNAME_RE = /^[a-z0-9._-]{3,50}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function parseSecret(credentialType, secret, errors) {
  if (credentialType === 'PIN' && !/^\d{4,6}$/.test(secret)) errors.secret = 'PIN must be 4 to 6 digits.';
  if (credentialType === 'PASSWORD' && (secret.length < 8 || secret.length > 128)) errors.secret = 'Password must be 8 to 128 characters.';
}

/** "9876543210", "+91 98765 43210", "raju@gmail.com" or "raju" -> which field to look up. */
function parseIdentifier(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (value.includes('@')) return { field: 'email', value: value.toLowerCase() };
  const phone = parsePhone(value);
  if (!phone.error && phone.value) return { field: 'phone', value: phone.value };
  return { field: 'username', value: value.toLowerCase() };
}

/**
 * New contractor account (sign-up, or created by the admin):
 * { name, username, phone, email?, credentialType, secret }
 */
function validateSignup(body = {}) {
  const errors = {};
  const value = {};
  const name = parseText(body.name, 'Name', { required: true, max: 100 });
  if (name.error) errors.name = name.error;
  else value.name = name.value;

  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!USERNAME_RE.test(username)) errors.username = 'Username must be 3-50 characters: letters, digits, dot, dash or underscore.';
  else if (/^\d+$/.test(username)) errors.username = 'Username cannot be only digits (that looks like a phone number).';
  else value.username = username;

  if (isBlank(body.phone)) errors.phone = 'Phone number is required.';
  else {
    const phone = parsePhone(body.phone);
    if (phone.error) errors.phone = phone.error;
    else value.phone = phone.value;
  }

  if (!isBlank(body.email)) {
    const email = String(body.email).trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
    else value.email = email;
  }

  const credentialType = body.credentialType === 'PIN' ? 'PIN' : body.credentialType === 'PASSWORD' ? 'PASSWORD' : null;
  if (!credentialType) errors.credentialType = 'Choose a password or a PIN.';
  const secret = typeof body.secret === 'string' ? body.secret : '';
  parseSecret(credentialType, secret, errors);
  value.credentialType = credentialType;
  value.secret = secret;

  return done(value, errors);
}

/** Profile edit: { name, phone } (phone may be cleared only for older accounts that never had one). */
function validateProfile(body = {}) {
  const errors = {};
  const value = {};
  if (body.name !== undefined) {
    const name = parseText(body.name, 'Name', { required: true, max: 100 });
    if (name.error) errors.name = name.error;
    else value.name = name.value;
  }
  if (body.phone !== undefined) {
    if (isBlank(body.phone)) errors.phone = 'Phone number is required.';
    else {
      const phone = parsePhone(body.phone);
      if (phone.error) errors.phone = phone.error;
      else value.phone = phone.value;
    }
  }
  return done(value, errors);
}

/** Login details: username + password (8+ chars) or PIN (4-6 digits). */
function validateCredentials(body = {}, { requireType = true } = {}) {
  const errors = {};
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!USERNAME_RE.test(username)) errors.username = 'Username must be 3-50 characters: letters, digits, dot, dash or underscore.';

  const credentialType = body.credentialType === 'PIN' ? 'PIN' : body.credentialType === 'PASSWORD' ? 'PASSWORD' : null;
  if (requireType && !credentialType) errors.credentialType = 'Choose a password or a PIN.';

  const secret = typeof body.secret === 'string' ? body.secret : '';
  parseSecret(credentialType, secret, errors);
  if (!requireType && !secret) errors.secret = 'Enter your password or PIN.';

  return done({ username, credentialType, secret }, errors);
}

module.exports = {
  ENTRY_TYPES,
  LEAVE_DURATIONS,
  isObjectId,
  validateWorker,
  validateNewEntry,
  buildEntryDocs,
  quantityAllowed,
  parseQuantity,
  validateEntryUpdate,
  validateDateRange,
  validatePayment,
  validateAttendance,
  validateCredentials,
  validateSignup,
  validateProfile,
  parseIdentifier,
  parsePhone,
  EMAIL_RE,
};
