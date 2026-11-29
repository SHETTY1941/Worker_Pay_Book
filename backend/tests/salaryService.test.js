const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { computeSalary } = require('../services/salaryService');
const { parseDateOnly } = require('../utils/dates');

const d = (s) => parseDateOnly(s);
const leave = (date, reason = '') => ({ date: d(date), type: 'LEAVE', amount: null, reason });
const money = (date, amount, reason = '') => ({ date: d(date), type: 'MONEY_TAKEN', amount, reason });

const run = (monthlySalary, start, end, entries = []) =>
  computeSalary({ monthlySalary, startDate: d(start), endDate: d(end), entries });

describe('computeSalary', () => {
  test('matches the worked example from the specification', () => {
    const r = run(15000, '2026-11-01', '2026-11-30', [
      leave('2026-11-10'),
      leave('2026-11-20'),
      money('2026-11-05', 1000),
      money('2026-11-15', 500),
    ]);
    assert.equal(r.totalDays, 30);
    assert.equal(r.leaveDays, 2);
    assert.equal(r.workingDays, 28);
    assert.equal(r.dailyWage, 500);
    assert.equal(r.salaryEarned, 14000);
    assert.equal(r.totalMoneyTaken, 1500);
    assert.equal(r.finalSettlement, 12500);
    assert.equal(r.settlementStatus, 'CONTRACTOR_PAYS');
  });

  test('total days include both start and end dates', () => {
    assert.equal(run(15000, '2026-11-01', '2026-11-01').totalDays, 1);
    assert.equal(run(15000, '2026-11-01', '2026-11-30').totalDays, 30);
    assert.equal(run(15000, '2026-12-01', '2026-12-31').totalDays, 31);
    assert.equal(run(15000, '2028-02-01', '2028-02-29').totalDays, 29); // leap year
    assert.equal(run(15000, '2026-12-25', '2027-01-05').totalDays, 12); // across a year
  });

  test('a 31-day month pays 31 days (salary / 30 x days)', () => {
    const r = run(15000, '2026-12-01', '2026-12-31');
    assert.equal(r.salaryEarned, 15500);
  });

  test('multiple leave records on the same date count as one leave day', () => {
    const r = run(15000, '2026-11-01', '2026-11-30', [
      leave('2026-11-10', 'morning'),
      leave('2026-11-10', 'afternoon'),
      leave('2026-11-10'),
      leave('2026-11-11'),
    ]);
    assert.equal(r.leaveDays, 2);
    assert.deepEqual(r.leaveDates, ['2026-11-10', '2026-11-11']);
    assert.equal(r.workingDays, 28);
  });

  test('multiple money transactions on the same date are all included', () => {
    const r = run(15000, '2026-11-01', '2026-11-30', [
      money('2026-11-05', 200),
      money('2026-11-05', 300),
      money('2026-11-05', 500),
    ]);
    assert.equal(r.totalMoneyTaken, 1000);
    assert.equal(r.moneyTransactions.length, 3);
  });

  test('leave and money on the same date are independent', () => {
    const r = run(15000, '2026-11-01', '2026-11-30', [leave('2026-11-28'), money('2026-11-28', 500)]);
    assert.equal(r.leaveDays, 1);
    assert.equal(r.totalMoneyTaken, 500);
    assert.equal(r.salaryEarned, 14500);
    assert.equal(r.finalSettlement, 14000);
  });

  test('records outside the selected period are ignored', () => {
    const r = run(15000, '2026-11-01', '2026-11-30', [
      leave('2026-10-31'),
      leave('2026-12-01'),
      money('2026-10-31', 999),
      money('2026-12-01', 999),
      leave('2026-11-01'), // boundaries are inclusive
      money('2026-11-30', 100),
    ]);
    assert.equal(r.leaveDays, 1);
    assert.equal(r.totalMoneyTaken, 100);
  });

  test('negative settlement when the worker took more than earned', () => {
    const r = run(15000, '2026-11-01', '2026-11-10', [money('2026-11-02', 8000)]);
    assert.equal(r.salaryEarned, 5000);
    assert.equal(r.finalSettlement, -3000);
    assert.equal(r.settlementStatus, 'WORKER_OWES');
  });

  test('zero settlement', () => {
    const r = run(15000, '2026-11-01', '2026-11-10', [money('2026-11-02', 5000)]);
    assert.equal(r.finalSettlement, 0);
    assert.equal(r.settlementStatus, 'SETTLED');
  });

  test('every day on leave earns nothing', () => {
    const r = run(15000, '2026-11-01', '2026-11-03', [leave('2026-11-01'), leave('2026-11-02'), leave('2026-11-03')]);
    assert.equal(r.workingDays, 0);
    assert.equal(r.salaryEarned, 0);
  });

  test('avoids floating-point drift with non-round daily wages', () => {
    // 10000 / 30 = 333.333... ; 30 days must give exactly 10000, not 9999.90
    const r = run(10000, '2026-11-01', '2026-11-30');
    assert.equal(r.dailyWage, 333.33);
    assert.equal(r.salaryEarned, 10000);

    // 0.1 + 0.2 style amounts must add exactly
    const m = run(15000, '2026-11-01', '2026-11-30', [money('2026-11-02', 0.1), money('2026-11-03', 0.2)]);
    assert.equal(m.totalMoneyTaken, 0.3);
  });

  test('rounds salary earned half-up to the nearest paisa', () => {
    // 12345 * 7 / 30 = 2880.5 rupees exactly -> 2880.50
    assert.equal(run(12345, '2026-11-01', '2026-11-07').salaryEarned, 2880.5);
    // 1000.01 * 1 / 30 = 33.3336... -> 33.33
    assert.equal(run(1000.01, '2026-11-01', '2026-11-01').salaryEarned, 33.33);
    // 1000.05 * 1 / 30 = 33.335 -> 33.34 (half-up)
    assert.equal(run(1000.05, '2026-11-01', '2026-11-01').salaryEarned, 33.34);
  });

  test('rejects an end date before the start date', () => {
    assert.throws(() => run(15000, '2026-11-30', '2026-11-01'), RangeError);
  });
});
