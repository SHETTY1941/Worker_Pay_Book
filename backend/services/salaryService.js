const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const SalaryCalculation = require('../models/SalaryCalculation');
const ApiError = require('../utils/ApiError');
const { ENTRY_TYPES, LEAVE_DURATIONS } = require('../utils/constants');
const { toDateKey, inclusiveDayCount, addDays } = require('../utils/dates');
const { toPaise, fromPaise, divideRoundHalfUp } = require('../utils/money');
const { runInTransaction } = require('../utils/transaction');

const DAYS_PER_MONTH = 30;

function settlementStatusOf(paise) {
  if (paise > 0) return 'CONTRACTOR_PAYS';
  if (paise < 0) return 'WORKER_OWES';
  return 'SETTLED';
}

/**
 * Pure salary calculation. No database access, so it is easy to test.
 *
 *  1. Total days     = calendar days from start to end, both included
 *  2. Leave days     = per date: 1 if any FULL leave, else 0.5 if any HALF leave
 *                      (several leave records on one date never count more than once)
 *  3. Working days   = total days - leave days (can end in .5)
 *  4. Daily wage     = monthly salary / 30, or the worker's daily rate
 *  5. Salary earned  = working days x daily wage
 *  6. Extra pay      = sum of every EXTRA_PAY entry in range
 *  7. Money taken    = sum of every MONEY_TAKEN entry in range
 *  8. Settlement     = salary earned + extra pay - money taken + previous balance
 *
 * Money is integer paise. Days are counted in half-day units so that
 * salary earned = salary x halfDays / 60 (monthly) or rate x halfDays / 2 (daily)
 * is rounded once, at the end.
 */
/** Half-up integer division for BigInt (non-negative numerator). */
function divideRoundHalfUpBig(numerator, denominator) {
  return (2n * numerator + denominator) / (2n * denominator);
}
const hundredths = (n) => Math.round(Number(n) * 100);

function computeSalary({ payType = 'MONTHLY', monthlySalary, dailyRate, unitRate, dailyQuantity, taskRate, startDate, endDate, entries, previousBalance = 0 }) {
  if (!(startDate instanceof Date) || !(endDate instanceof Date)) throw new TypeError('startDate and endDate must be Dates');
  if (endDate < startDate) throw new RangeError('endDate cannot be earlier than startDate');

  const startKey = toDateKey(startDate);
  const endKey = toDateKey(endDate);
  const totalDays = inclusiveDayCount(startDate, endDate);

  const leaveByDate = new Map(); // date -> FULL | HALF
  const quantityByDate = new Map(); // date -> hundredths of a unit (QUANTITY / TASK records)
  const quantityItems = [];
  const moneyTransactions = [];
  const extraPayItems = [];
  let moneyTakenPaise = 0;
  let extraPayPaise = 0;

  for (const entry of entries) {
    const key = toDateKey(entry.date);
    if (key < startKey || key > endKey) continue;

    if (entry.type === ENTRY_TYPES.LEAVE) {
      const duration = entry.leaveDuration === LEAVE_DURATIONS.HALF ? LEAVE_DURATIONS.HALF : LEAVE_DURATIONS.FULL;
      if (duration === LEAVE_DURATIONS.FULL || !leaveByDate.has(key)) leaveByDate.set(key, duration);
    } else if (entry.type === ENTRY_TYPES.MONEY_TAKEN) {
      const paise = toPaise(entry.amount);
      moneyTakenPaise += paise;
      moneyTransactions.push({ date: key, amount: fromPaise(paise), reason: entry.reason || '' });
    } else if (entry.type === ENTRY_TYPES.EXTRA_PAY) {
      const paise = toPaise(entry.amount);
      extraPayPaise += paise;
      extraPayItems.push({ date: key, amount: fromPaise(paise), reason: entry.reason || '' });
    } else if (entry.type === ENTRY_TYPES.QUANTITY || entry.type === ENTRY_TYPES.TASK) {
      // Several records on one day add up (e.g. morning and evening milk).
      const h = hundredths(entry.quantity);
      quantityByDate.set(key, (quantityByDate.get(key) || 0) + h);
      quantityItems.push({ date: key, quantity: h / 100, reason: entry.reason || '' });
    }
  }

  const leaveDates = [];
  const halfLeaveDates = [];
  for (const [key, duration] of leaveByDate) (duration === LEAVE_DURATIONS.FULL ? leaveDates : halfLeaveDates).push(key);
  leaveDates.sort();
  halfLeaveDates.sort();

  const leaveHalves = leaveDates.length * 2 + halfLeaveDates.length;
  const workingHalves = totalDays * 2 - leaveHalves;

  let dailyWagePaise;
  let salaryEarnedPaise;
  let monthlySalaryOut = null;
  const extras = {};
  let workingDaysOut = workingHalves / 2;
  let leaveDaysOut = leaveHalves / 2;

  if (payType === 'PER_UNIT') {
    // Every day: the delivered quantity if recorded, otherwise the usual quantity,
    // except days marked "not delivered" (full) or half (half the usual quantity).
    const ratePaise = toPaise(unitRate);
    const usualH = hundredths(dailyQuantity || 0);
    let totalH = 0;
    let deliveredDays = 0;
    let skippedDays = 0;
    for (let i = 0; i < totalDays; i += 1) {
      const key = toDateKey(addDays(startDate, i));
      let dayH;
      if (quantityByDate.has(key)) dayH = quantityByDate.get(key);
      else if (leaveByDate.get(key) === LEAVE_DURATIONS.FULL) dayH = 0;
      else if (leaveByDate.get(key) === LEAVE_DURATIONS.HALF) dayH = Math.round(usualH / 2);
      else dayH = usualH;
      if (dayH > 0) deliveredDays += 1;
      else if (leaveByDate.has(key)) skippedDays += 1;
      totalH += dayH;
    }
    dailyWagePaise = ratePaise;
    salaryEarnedPaise = Number(divideRoundHalfUpBig(BigInt(totalH) * BigInt(ratePaise), 100n));
    Object.assign(extras, { unitRate: fromPaise(ratePaise), dailyQuantity: usualH / 100, totalQuantity: totalH / 100, deliveredDays, skippedDays });
    workingDaysOut = deliveredDays;
    leaveDaysOut = skippedDays;
  } else if (payType === 'PER_TASK') {
    const ratePaise = toPaise(taskRate);
    let totalH = 0;
    for (const h of quantityByDate.values()) totalH += h;
    dailyWagePaise = ratePaise;
    salaryEarnedPaise = Number(divideRoundHalfUpBig(BigInt(totalH) * BigInt(ratePaise), 100n));
    Object.assign(extras, { taskRate: fromPaise(ratePaise), totalTasks: totalH / 100 });
    workingDaysOut = quantityByDate.size;
    leaveDaysOut = 0;
  } else if (payType === 'DAILY') {
    dailyWagePaise = toPaise(dailyRate);
    salaryEarnedPaise = divideRoundHalfUp(dailyWagePaise * workingHalves, 2);
  } else {
    const salaryPaise = toPaise(monthlySalary);
    monthlySalaryOut = fromPaise(salaryPaise);
    dailyWagePaise = divideRoundHalfUp(salaryPaise, DAYS_PER_MONTH); // for display
    salaryEarnedPaise = divideRoundHalfUp(salaryPaise * workingHalves, DAYS_PER_MONTH * 2);
  }

  const previousBalancePaise = toPaise(previousBalance || 0);
  const finalPaise = salaryEarnedPaise + extraPayPaise - moneyTakenPaise + previousBalancePaise;

  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  moneyTransactions.sort(byDate);
  extraPayItems.sort(byDate);

  quantityItems.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    startDate: startKey,
    endDate: endKey,
    payType: ['DAILY', 'PER_UNIT', 'PER_TASK'].includes(payType) ? payType : 'MONTHLY',
    monthlySalary: monthlySalaryOut,
    totalDays,
    leaveDays: leaveDaysOut,
    workingDays: workingDaysOut,
    ...extras,
    dailyWage: fromPaise(dailyWagePaise),
    salaryEarned: fromPaise(salaryEarnedPaise),
    totalExtraPay: fromPaise(extraPayPaise),
    totalMoneyTaken: fromPaise(moneyTakenPaise),
    previousBalance: fromPaise(previousBalancePaise),
    finalSettlement: fromPaise(finalPaise),
    settlementStatus: settlementStatusOf(finalPaise),
    leaveDates,
    halfLeaveDates,
    quantityItems,
    moneyTransactions,
    extraPayItems,
  };
}

/** What is still open after a payment: positive = contractor still owes the worker. */
function remainingAfterPayment(finalSettlement, amount) {
  const finalPaise = toPaise(finalSettlement);
  const sign = finalPaise > 0 ? 1 : finalPaise < 0 ? -1 : 0;
  return fromPaise(finalPaise - sign * toPaise(amount));
}

/**
 * The worker's position after their most recent paid calculation:
 * settledUpTo (YYYY-MM-DD or null), balance carried forward, and that calculation's id.
 */
async function getSettlementState(workerId, session = null) {
  const last = await SalaryCalculation.findOne({ workerId, payment: mongoose.trusted({ $ne: null }) })
    .sort({ endDate: -1 })
    .select('endDate payment')
    .session(session)
    .lean();
  if (!last) return { settledUpTo: null, balance: 0, lastPaidCalculationId: null, lastPaidOn: null };
  return {
    settledUpTo: toDateKey(last.endDate),
    balance: last.payment.remainingBalance,
    lastPaidCalculationId: String(last._id),
    lastPaidOn: toDateKey(last.payment.paidOn),
  };
}

/** Rejects changes to records dated inside an already-paid period. */
async function assertDateUnlocked(workerId, date, session = null) {
  const { settledUpTo } = await getSettlementState(workerId, session);
  if (settledUpTo && toDateKey(date) <= settledUpTo) {
    throw new ApiError(409, `This date is in a paid period (settled up to ${settledUpTo}). Undo that payment first to change records in it.`, undefined, 'PERIOD_LOCKED');
  }
}

async function getWorkerOrThrow(contractorId, workerId, session = null) {
  const worker = await Worker.findOne({ _id: workerId, contractorId }).session(session).lean();
  if (!worker) throw ApiError.notFound('Worker not found.');
  return worker;
}

/** Loads the worker, their entries in the range and their carried balance, then computes. */
async function calculateForWorker(contractorId, workerId, startDate, endDate, session = null) {
  const worker = await getWorkerOrThrow(contractorId, workerId, session);
  const state = await getSettlementState(workerId, session);

  if (state.settledUpTo && toDateKey(startDate) <= state.settledUpTo) {
    throw ApiError.badRequest(`Already settled up to ${state.settledUpTo}. Choose a start date after that.`, {
      startDate: `Already paid up to ${state.settledUpTo}. Start after that date.`,
    });
  }

  const entries = await WorkEntry.find({
    workerId,
    contractorId,
    date: mongoose.trusted({ $gte: startDate, $lt: addDays(endDate, 1) }),
  })
    .select('date type amount quantity reason leaveDuration')
    .session(session)
    .lean();

  const result = computeSalary({
    payType: worker.payType || 'MONTHLY',
    monthlySalary: worker.monthlySalary,
    dailyRate: worker.dailyRate,
    unitRate: worker.unitRate,
    dailyQuantity: worker.dailyQuantity,
    taskRate: worker.taskRate,
    startDate,
    endDate,
    entries,
    previousBalance: state.balance,
  });
  return {
    workerId: String(worker._id),
    workerName: worker.name,
    category: worker.category || 'LABOUR',
    categoryLabel: worker.categoryLabel || '',
    group: worker.group || 'WORK',
    unitName: worker.payType === 'PER_UNIT' ? worker.unitName : '',
    taskName: worker.payType === 'PER_TASK' ? worker.taskName : '',
    previousCalculationId: state.lastPaidCalculationId,
    settledUpTo: state.settledUpTo,
    ...result,
  };
}

/** Recalculates on the server (never trusts client numbers) and stores a snapshot. */
async function saveCalculation(contractorId, workerId, startDate, endDate) {
  const result = await calculateForWorker(contractorId, workerId, startDate, endDate);
  const { settledUpTo, ...snapshot } = result;
  const saved = await SalaryCalculation.create({ ...snapshot, contractorId, startDate, endDate, calculatedAt: new Date() });
  return saved.toObject();
}

async function listCalculations(contractorId, workerId) {
  await getWorkerOrThrow(contractorId, workerId);
  return SalaryCalculation.find({ workerId, contractorId })
    .select('-leaveDates -halfLeaveDates -moneyTransactions -extraPayItems -quantityItems')
    .sort({ endDate: -1, calculatedAt: -1 })
    .lean();
}

/** A saved calculation plus whether it can be paid, undone or deleted right now. */
async function getCalculation(contractorId, calculationId) {
  const calc = await SalaryCalculation.findOne({ _id: calculationId, contractorId }).lean();
  if (!calc) throw ApiError.notFound('Saved calculation not found.');
  const state = await getSettlementState(calc.workerId);
  const isLatestPaid = Boolean(calc.payment) && String(calc._id) === state.lastPaidCalculationId;
  const chainMatches = String(calc.previousCalculationId || '') === String(state.lastPaidCalculationId || '');
  const afterSettled = !state.settledUpTo || toDateKey(calc.startDate) > state.settledUpTo;
  return {
    ...calc,
    actions: {
      canMarkPaid: !calc.payment && chainMatches && afterSettled,
      canUndoPayment: isLatestPaid,
      canDelete: !calc.payment,
      settledUpTo: state.settledUpTo,
    },
  };
}

const SNAPSHOT_FIELDS = ['totalDays', 'leaveDays', 'workingDays', 'dailyWage', 'salaryEarned', 'totalExtraPay', 'totalMoneyTaken', 'previousBalance', 'finalSettlement'];

/**
 * Records a payment against a saved calculation. Allowed only when the calculation
 * is the next one in line and still matches the current records, so a period is never
 * paid on outdated numbers.
 */
async function markPaid(contractorId, calculationId, payment) {
  return runInTransaction(async (session) => {
    const calc = await SalaryCalculation.findOne({ _id: calculationId, contractorId }).session(session);
    if (!calc) throw ApiError.notFound('Saved calculation not found.');
    if (calc.payment) throw new ApiError(409, 'This calculation is already marked as paid.');

    const state = await getSettlementState(calc.workerId, session);
    if (String(calc.previousCalculationId || '') !== String(state.lastPaidCalculationId || '') ||
        (state.settledUpTo && toDateKey(calc.startDate) <= state.settledUpTo)) {
      throw new ApiError(409, 'Another payment was recorded after this calculation was saved. Calculate again and save a new one.', undefined, 'STALE_CALCULATION');
    }

    const fresh = await calculateForWorker(contractorId, calc.workerId, calc.startDate, calc.endDate, session);
    const changed = SNAPSHOT_FIELDS.some((f) => toPaise(fresh[f]) !== toPaise(calc[f] ?? 0));
    if (changed) {
      throw new ApiError(409, 'Records or pay changed since this calculation was saved. Calculate again and save a new one before paying.', undefined, 'STALE_CALCULATION');
    }

    const max = Math.abs(calc.finalSettlement);
    if (payment.amount > max + 1e-9) {
      throw ApiError.badRequest('Please correct the amount.', { amount: `Amount cannot be more than ${max}.` });
    }

    calc.payment = { ...payment, remainingBalance: remainingAfterPayment(calc.finalSettlement, payment.amount), recordedAt: new Date() };
    await calc.save({ session });
    return calc.toObject();
  });
}

/** Removes the payment from the most recent paid calculation only. */
async function undoPayment(contractorId, calculationId) {
  const calc = await SalaryCalculation.findOne({ _id: calculationId, contractorId });
  if (!calc) throw ApiError.notFound('Saved calculation not found.');
  if (!calc.payment) throw new ApiError(409, 'This calculation is not marked as paid.');
  const state = await getSettlementState(calc.workerId);
  if (String(calc._id) !== state.lastPaidCalculationId) {
    throw new ApiError(409, 'Only the most recent payment can be undone. Undo later payments first.');
  }
  calc.payment = null;
  await calc.save();
  return calc.toObject();
}

async function deleteCalculation(contractorId, calculationId) {
  const calc = await SalaryCalculation.findOne({ _id: calculationId, contractorId }).lean();
  if (!calc) throw ApiError.notFound('Saved calculation not found.');
  if (calc.payment) throw new ApiError(409, 'A paid calculation cannot be deleted. Undo the payment first.');
  await SalaryCalculation.deleteOne({ _id: calc._id, contractorId });
  return { _id: calc._id };
}

module.exports = {
  DAYS_PER_MONTH,
  computeSalary,
  remainingAfterPayment,
  getSettlementState,
  assertDateUnlocked,
  calculateForWorker,
  saveCalculation,
  listCalculations,
  getCalculation,
  markPaid,
  undoPayment,
  deleteCalculation,
};
