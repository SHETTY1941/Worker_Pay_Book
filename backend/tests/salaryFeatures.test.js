const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { computeSalary, remainingAfterPayment } = require('../services/salaryService');
const { parseDateOnly } = require('../utils/dates');

const d = (s) => parseDateOnly(s);
const leave = (date, leaveDuration = 'FULL') => ({ date: d(date), type: 'LEAVE', leaveDuration, amount: null });
const money = (date, amount) => ({ date: d(date), type: 'MONEY_TAKEN', amount });
const extra = (date, amount) => ({ date: d(date), type: 'EXTRA_PAY', amount });
const run = (opts, entries = []) =>
  computeSalary({ startDate: d(opts.start || '2026-11-01'), endDate: d(opts.end || '2026-11-30'), entries, ...opts });

describe('half-day leave', () => {
  test('a half day counts 0.5', () => {
    const r = run({ monthlySalary: 15000 }, [leave('2026-11-03', 'HALF'), leave('2026-11-04'), leave('2026-11-05', 'HALF')]);
    assert.equal(r.leaveDays, 2);
    assert.equal(r.workingDays, 28);
    assert.equal(r.salaryEarned, 14000);
    assert.deepEqual(r.halfLeaveDates, ['2026-11-03', '2026-11-05']);
    assert.deepEqual(r.leaveDates, ['2026-11-04']);
  });

  test('leave days can end in .5 and salary uses it exactly', () => {
    const r = run({ monthlySalary: 15000 }, [leave('2026-11-03', 'HALF')]);
    assert.equal(r.leaveDays, 0.5);
    assert.equal(r.workingDays, 29.5);
    assert.equal(r.salaryEarned, 14750);
  });

  test('a full and a half leave on the same date count as one full day', () => {
    const r = run({ monthlySalary: 15000 }, [leave('2026-11-03', 'HALF'), leave('2026-11-03', 'FULL')]);
    assert.equal(r.leaveDays, 1);
    assert.deepEqual(r.halfLeaveDates, []);
  });

  test('two half-day records on one date still count as one half day', () => {
    assert.equal(run({ monthlySalary: 15000 }, [leave('2026-11-03', 'HALF'), leave('2026-11-03', 'HALF')]).leaveDays, 0.5);
  });

  test('older leave records without a duration count as a full day', () => {
    const r = run({ monthlySalary: 15000 }, [{ date: d('2026-11-03'), type: 'LEAVE', amount: null }]);
    assert.equal(r.leaveDays, 1);
  });
});

describe('extra pay', () => {
  test('adds to the settlement, independent of money taken', () => {
    const r = run({ monthlySalary: 15000 }, [extra('2026-11-10', 200), extra('2026-11-10', 300), money('2026-11-10', 1000)]);
    assert.equal(r.totalExtraPay, 500);
    assert.equal(r.finalSettlement, 15000 + 500 - 1000);
    assert.equal(r.extraPayItems.length, 2);
  });

  test('outside the range is ignored', () => {
    assert.equal(run({ monthlySalary: 15000 }, [extra('2026-12-01', 999)]).totalExtraPay, 0);
  });
});

describe('daily-rate workers', () => {
  test('earn working days x daily rate', () => {
    const r = run({ payType: 'DAILY', dailyRate: 600 }, [leave('2026-11-02'), leave('2026-11-03', 'HALF')]);
    assert.equal(r.dailyWage, 600);
    assert.equal(r.monthlySalary, null);
    assert.equal(r.workingDays, 28.5);
    assert.equal(r.salaryEarned, 17100);
  });

  test('half-day rounding is exact for odd paise', () => {
    // 555.55 x 0.5 = 277.775 -> 277.78 (half-up)
    const r = run({ payType: 'DAILY', dailyRate: 555.55, start: '2026-11-01', end: '2026-11-01' }, [leave('2026-11-01', 'HALF')]);
    assert.equal(r.salaryEarned, 277.78);
  });
});

describe('carry-forward', () => {
  test('previous balance owed to the worker is added', () => {
    const r = run({ monthlySalary: 15000, previousBalance: 500 });
    assert.equal(r.previousBalance, 500);
    assert.equal(r.finalSettlement, 15500);
  });

  test('a debt from last period is subtracted and can keep the worker in debt', () => {
    const r = run({ monthlySalary: 15000, start: '2026-11-01', end: '2026-11-05', previousBalance: -3000 });
    assert.equal(r.salaryEarned, 2500);
    assert.equal(r.finalSettlement, -500);
    assert.equal(r.settlementStatus, 'WORKER_OWES');
  });

  test('remaining balance after a payment', () => {
    assert.equal(remainingAfterPayment(12500, 12000), 500); // paid less: 500 still owed to worker
    assert.equal(remainingAfterPayment(12500, 12500), 0);
    assert.equal(remainingAfterPayment(-1000, 0), -1000); // worker repaid nothing: still owes 1000
    assert.equal(remainingAfterPayment(-1000, 400), -600); // worker repaid 400
    assert.equal(remainingAfterPayment(0, 0), 0);
    assert.equal(remainingAfterPayment(0.3, 0.1), 0.2); // exact, no float drift
  });
});

describe('per unit (milk, newspaper, water)', () => {
  const qty = (date, quantity) => ({ date: d(date), type: 'QUANTITY', quantity });
  test('usual quantity every day, skipped days 0, recorded days override, same-day records add up', () => {
    const r = run({ payType: 'PER_UNIT', unitRate: 60, dailyQuantity: 1.5 }, [leave('2026-11-05'), leave('2026-11-06'), qty('2026-11-10', 2), qty('2026-11-10', 0.5), money('2026-11-15', 100)]);
    assert.equal(r.totalQuantity, 43);
    assert.equal(r.deliveredDays, 28);
    assert.equal(r.skippedDays, 2);
    assert.equal(r.salaryEarned, 2580);
    assert.equal(r.finalSettlement, 2480);
  });

  test('half-day leave delivers half the usual quantity', () => {
    const r = run({ payType: 'PER_UNIT', unitRate: 60, dailyQuantity: 1, start: '2026-11-01', end: '2026-11-02' }, [leave('2026-11-02', 'HALF')]);
    assert.equal(r.totalQuantity, 1.5);
  });

  test('on-demand items (usual 0) only count recorded deliveries', () => {
    const r = run({ payType: 'PER_UNIT', unitRate: 35, dailyQuantity: 0 }, [qty('2026-11-03', 2), qty('2026-11-20', 1)]);
    assert.equal(r.totalQuantity, 3);
    assert.equal(r.salaryEarned, 105);
  });

  test('exact paise for fractional prices and quantities over a long period', () => {
    // 365 days x 1.25 L = 456.25 L x Rs 57.33 = 26156.8125 -> 26156.81
    const r = run({ payType: 'PER_UNIT', unitRate: 57.33, dailyQuantity: 1.25, start: '2026-01-01', end: '2026-12-31' });
    assert.equal(r.totalQuantity, 456.25);
    assert.equal(r.salaryEarned, 26156.81);
  });
});

describe('per task (washing, ironing)', () => {
  const task = (date, quantity) => ({ date: d(date), type: 'TASK', quantity });
  test('pieces in range x price; leave does not matter', () => {
    const r = run({ payType: 'PER_TASK', taskRate: 10 }, [task('2026-11-03', 25), task('2026-11-17', 18), task('2026-12-01', 99), leave('2026-11-04')]);
    assert.equal(r.totalTasks, 43);
    assert.equal(r.salaryEarned, 430);
    assert.equal(r.leaveDays, 0);
  });

  test('carry-forward and advances work the same as for salaries', () => {
    const r = run({ payType: 'PER_TASK', taskRate: 12.5, previousBalance: -50 }, [task('2026-11-03', 10), money('2026-11-04', 20)]);
    assert.equal(r.finalSettlement, 125 - 20 - 50);
  });
});
