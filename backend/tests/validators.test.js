const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  validateWorker,
  validateNewEntry,
  buildEntryDocs,
  validateEntryUpdate,
  validateDateRange,
} = require('../utils/validators');
const { parseDateOnly } = require('../utils/dates');

describe('validateWorker', () => {
  test('accepts a valid worker and normalises the phone number', () => {
    const { value, errors } = validateWorker({ name: '  Ravi  Kumar ', village: 'Basar', phone: '+91 98765-43210', monthlySalary: '15000' });
    assert.equal(errors, null);
    assert.equal(value.name, 'Ravi Kumar');
    assert.equal(value.village, 'Basar');
    assert.equal(value.phone, '9876543210');
    assert.equal(value.monthlySalary, 15000);
    assert.equal(value.payType, 'MONTHLY');
    assert.equal(value.category, 'LABOUR', 'no category = construction labour');
    assert.equal(value.dailyRate, null);
    assert.equal(value.unitRate, null);
  });

  test('phone is optional', () => {
    assert.equal(validateWorker({ name: 'A', village: 'B', monthlySalary: 1 }).errors, null);
  });

  test('rejects empty name/village, bad phone and non-positive salary', () => {
    const { errors } = validateWorker({ name: ' ', village: '', phone: '12345', monthlySalary: -5 });
    assert.ok(errors.name && errors.village && errors.phone && errors.monthlySalary);
    assert.ok(validateWorker({ name: 'A', village: 'B', monthlySalary: 0 }).errors.monthlySalary);
    assert.ok(validateWorker({ name: 'A', village: 'B', monthlySalary: 'abc' }).errors.monthlySalary);
    assert.ok(validateWorker({ name: 'A', village: 'B', monthlySalary: 100.555 }).errors.monthlySalary);
  });

  test('partial update only checks provided fields', () => {
    const { value, errors } = validateWorker({ monthlySalary: 18000 }, { partial: true, existing: { payType: 'MONTHLY' } });
    assert.equal(errors, null);
    assert.equal(value.monthlySalary, 18000);
    assert.equal(value.name, undefined);
  });

  test('daily workers need a daily rate instead of a monthly salary', () => {
    const { value, errors } = validateWorker({ name: 'A', village: 'B', payType: 'DAILY', dailyRate: 650 });
    assert.equal(errors, null);
    assert.equal(value.dailyRate, 650);
    assert.equal(value.monthlySalary, null);
    assert.ok(validateWorker({ name: 'A', village: 'B', payType: 'DAILY' }).errors.dailyRate);
    assert.ok(validateWorker({ payType: 'DAILY' }, { partial: true, existing: { payType: 'MONTHLY' } }).errors.dailyRate);
  });
});

describe('validateNewEntry + buildEntryDocs', () => {
  const workerId = '665f1c2a9b1e8a0012345678';

  test('leave only creates one LEAVE document', () => {
    const { value, errors } = validateNewEntry({ date: '2026-11-28', leave: true, reason: 'Fever' });
    assert.equal(errors, null);
    const docs = buildEntryDocs(workerId, value);
    assert.equal(docs.length, 1);
    assert.equal(docs[0].type, 'LEAVE');
    assert.equal(docs[0].amount, null);
  });

  test('money only creates one MONEY_TAKEN document', () => {
    const docs = buildEntryDocs(workerId, validateNewEntry({ date: '2026-11-28', amount: '500' }).value);
    assert.equal(docs.length, 1);
    assert.equal(docs[0].type, 'MONEY_TAKEN');
    assert.equal(docs[0].amount, 500);
  });

  test('leave + money on the same date creates two independent documents', () => {
    const docs = buildEntryDocs(workerId, validateNewEntry({ date: '2026-11-28', leave: true, reason: 'Personal work', amount: 500 }).value);
    assert.deepEqual(docs.map((x) => x.type), ['LEAVE', 'MONEY_TAKEN']);
    assert.equal(docs[0].date.getTime(), docs[1].date.getTime());
  });

  test('half-day leave and extra pay create their own documents', () => {
    const docs = buildEntryDocs(workerId, validateNewEntry({ date: '2026-11-28', leave: 'HALF', amount: 100, extraPay: 250 }).value);
    assert.deepEqual(docs.map((x) => [x.type, x.leaveDuration || null, x.amount]), [['LEAVE', 'HALF', null], ['MONEY_TAKEN', null, 100], ['EXTRA_PAY', null, 250]]);
  });

  test('requires a date and at least one of leave / amount', () => {
    assert.ok(validateNewEntry({ leave: true }).errors.date);
    assert.ok(validateNewEntry({ date: '2026-02-30', leave: true }).errors.date);
    assert.ok(validateNewEntry({ date: '2026-11-28' }).errors.entry);
    assert.ok(validateNewEntry({ date: '2026-11-28', leave: false, amount: '' }).errors.entry);
  });

  test('amount must be greater than zero', () => {
    assert.ok(validateNewEntry({ date: '2026-11-28', amount: 0 }).errors.amount);
    assert.ok(validateNewEntry({ date: '2026-11-28', amount: -10 }).errors.amount);
  });
});

describe('validateEntryUpdate', () => {
  const existingMoney = { type: 'MONEY_TAKEN', amount: 500, date: parseDateOnly('2026-11-28'), reason: '' };
  const existingLeave = { type: 'LEAVE', amount: null, date: parseDateOnly('2026-11-28'), reason: '' };

  test('changes only the given fields', () => {
    const { value, errors } = validateEntryUpdate({ amount: 750 }, existingMoney);
    assert.equal(errors, null);
    assert.equal(value.amount, 750);
    assert.equal(value.date, undefined);
  });

  test('switching to LEAVE clears the amount', () => {
    assert.equal(validateEntryUpdate({ type: 'LEAVE' }, existingMoney).value.amount, null);
  });

  test('switching to MONEY_TAKEN requires an amount', () => {
    assert.ok(validateEntryUpdate({ type: 'MONEY_TAKEN' }, existingLeave).errors.amount);
    assert.equal(validateEntryUpdate({ type: 'MONEY_TAKEN', amount: 300 }, existingLeave).errors, null);
  });
});

describe('validateDateRange', () => {
  test('accepts equal start and end dates', () => {
    assert.equal(validateDateRange({ startDate: '2026-11-01', endDate: '2026-11-01' }).errors, null);
  });
  test('rejects end before start and missing dates', () => {
    assert.ok(validateDateRange({ startDate: '2026-11-30', endDate: '2026-11-01' }).errors.endDate);
    assert.ok(validateDateRange({}).errors.startDate);
  });
});

describe('categories and home pay types', () => {
  test('home help does not need a village; work does', () => {
    assert.equal(validateWorker({ name: 'Lakshmi', category: 'MAID', monthlySalary: 4000 }).errors, null);
    assert.ok(validateWorker({ name: 'Ravi', category: 'MASON', monthlySalary: 15000 }).errors.village);
  });

  test('custom categories need a name', () => {
    assert.ok(validateWorker({ name: 'X', category: 'OTHER_HOME', monthlySalary: 100 }).errors.categoryLabel);
    assert.equal(validateWorker({ name: 'X', category: 'OTHER_HOME', categoryLabel: 'Gardener', monthlySalary: 100 }).errors, null);
    assert.ok(validateWorker({ name: 'X', category: 'PILOT', monthlySalary: 100 }).errors.category);
  });

  test('per unit: unit, price and usual quantity (0 allowed for on-demand)', () => {
    const ok = validateWorker({ name: 'Milk', category: 'MILK', payType: 'PER_UNIT', unitName: 'litre', unitRate: 60, dailyQuantity: 1.5 });
    assert.equal(ok.errors, null);
    assert.equal(ok.value.monthlySalary, null);
    assert.equal(validateWorker({ name: 'Water', category: 'OTHER_HOME', categoryLabel: 'Water cans', payType: 'PER_UNIT', unitName: 'can', unitRate: 30 }).value.dailyQuantity, 0);
    const bad = validateWorker({ name: 'Milk', category: 'MILK', payType: 'PER_UNIT', unitRate: -1, dailyQuantity: 1.234 }).errors;
    assert.ok(bad.unitName && bad.unitRate && bad.dailyQuantity);
  });

  test('per task: what is counted and the price', () => {
    assert.equal(validateWorker({ name: 'Dhobi', category: 'WASHING', payType: 'PER_TASK', taskName: 'clothes', taskRate: 10 }).errors, null);
    assert.ok(validateWorker({ name: 'Dhobi', category: 'WASHING', payType: 'PER_TASK' }).errors.taskRate);
  });

  test('switching pay type clears the old fields', () => {
    const r = validateWorker({ payType: 'PER_TASK', taskName: 'clothes', taskRate: 12 }, { partial: true, existing: { payType: 'MONTHLY', category: 'WASHING' } });
    assert.equal(r.errors, null);
    assert.equal(r.value.monthlySalary, null);
    assert.equal(r.value.taskRate, 12);
  });

  test('quantity records: QUANTITY for per-unit, TASK for per-task', () => {
    const value = validateNewEntry({ date: '2026-11-05', quantity: '2.5' }).value;
    assert.equal(buildEntryDocs('w', value, 'PER_UNIT')[0].type, 'QUANTITY');
    assert.equal(buildEntryDocs('w', value, 'PER_TASK')[0].type, 'TASK');
    assert.ok(validateNewEntry({ date: '2026-11-05', quantity: 0 }).errors.quantity);
  });
});
