// Client-side checks that mirror the backend rules. `t` translates the messages.
const PHONE_RE = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export function validateAmount(raw, t, { allowZero = false } = {}) {
  if (raw === '' || raw === null || raw === undefined) return t('validation.amountRequired');
  const n = Number(raw);
  if (!Number.isFinite(n)) return t('validation.number');
  if (allowZero ? n < 0 : n <= 0) return t(allowZero ? 'validation.zeroOrMore' : 'validation.positive');
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return t('validation.twoDecimals');
  if (n > 10000000) return t('validation.tooLarge');
  return null;
}

export function validateQuantity(raw, t, { allowZero = false } = {}) {
  if (raw === '' || raw === null || raw === undefined) return allowZero ? null : t('validation.quantityRequired');
  const n = Number(raw);
  if (!Number.isFinite(n)) return t('validation.number');
  if (allowZero ? n < 0 : n <= 0) return t(allowZero ? 'validation.zeroOrMore' : 'validation.positive');
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return t('validation.twoDecimals');
  if (n > 10000) return t('validation.tooLarge');
  return null;
}

export function validateWorkerForm(v, t) {
  const errors = {};
  if (!v.name.trim()) errors.name = t('validation.nameRequired');
  if (v.group !== 'HOME' && !v.village.trim()) errors.village = t('validation.villageRequired');
  if (v.phone.trim() && !PHONE_RE.test(v.phone.replace(/[\s-]/g, ''))) errors.phone = t('validation.phone');
  if ((v.category === 'OTHER_WORK' || v.category === 'OTHER_HOME') && !v.categoryLabel.trim()) errors.categoryLabel = t('validation.kindRequired');
  const amount = (field) => {
    const e = validateAmount(v[field], t);
    if (e) errors[field] = e;
  };
  if (v.payType === 'MONTHLY') amount('monthlySalary');
  if (v.payType === 'DAILY') amount('dailyRate');
  if (v.payType === 'PER_UNIT') {
    if (!v.unitName.trim()) errors.unitName = t('validation.unitRequired');
    amount('unitRate');
    const q = validateQuantity(v.dailyQuantity, t, { allowZero: true });
    if (q) errors.dailyQuantity = q;
  }
  if (v.payType === 'PER_TASK') {
    if (!v.taskName.trim()) errors.taskName = t('validation.taskRequired');
    amount('taskRate');
  }
  return errors;
}

export function validateDateRange(startDate, endDate, t) {
  const errors = {};
  if (!startDate) errors.startDate = t('validation.startRequired');
  if (!endDate) errors.endDate = t('validation.endRequired');
  if (startDate && endDate && endDate < startDate) errors.endDate = t('validation.endBeforeStart');
  return errors;
}

export function validateCredentialsForm({ username, credentialType, secret, confirm }, t, { skipUsername = false } = {}) {
  const errors = {};
  if (!skipUsername && !/^[a-z0-9._-]{3,50}$/i.test(username.trim())) errors.username = t('validation.username');
  if (credentialType === 'PIN' && !/^\d{4,6}$/.test(secret)) errors.secret = t('validation.pin');
  if (credentialType === 'PASSWORD' && (secret.length < 8 || secret.length > 128)) errors.secret = t('validation.password');
  if (!errors.secret && secret !== confirm) errors.confirm = t('validation.mismatch');
  return errors;
}

export function validateEmail(email, t) {
  const value = email.trim();
  if (!value) return t('validation.emailRequired');
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return t('validation.email');
  return null;
}
