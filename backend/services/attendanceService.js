const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const SalaryCalculation = require('../models/SalaryCalculation');
const ApiError = require('../utils/ApiError');
const { addDays, toDateKey } = require('../utils/dates');
const { insertAll } = require('./entryService');

/** worker id -> last settled date ("YYYY-MM-DD") for every worker who has a payment. */
async function settledUpToByWorker(workerIds) {
  const rows = await SalaryCalculation.aggregate([
    { $match: { workerId: mongoose.trusted({ $in: workerIds }), payment: mongoose.trusted({ $ne: null }) } },
    { $group: { _id: '$workerId', settledUpTo: { $max: '$endDate' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), toDateKey(r.settledUpTo)]));
}

/** Active workers with the records they already have on `date`. */
async function getDay(contractorId, date) {
  const workers = await Worker.find({ contractorId, status: mongoose.trusted({ $ne: 'INACTIVE' }) })
    .select('name village category categoryLabel group payType unitName dailyQuantity taskName')
    .sort({ name: 1 })
    .collation({ locale: 'en' })
    .lean();
  const ids = workers.map((w) => w._id);
  const [entries, settled] = await Promise.all([
    WorkEntry.find({ contractorId, workerId: mongoose.trusted({ $in: ids }), date: mongoose.trusted({ $gte: date, $lt: addDays(date, 1) }) })
      .select('workerId type leaveDuration amount quantity reason')
      .sort({ createdAt: 1 })
      .lean(),
    settledUpToByWorker(ids),
  ]);
  const key = toDateKey(date);
  const byWorker = new Map();
  for (const e of entries) {
    const list = byWorker.get(String(e.workerId)) || [];
    list.push(e.type === 'LEAVE' && !e.leaveDuration ? { ...e, leaveDuration: 'FULL' } : e);
    byWorker.set(String(e.workerId), list);
  }
  return workers.map((w) => {
    const settledUpTo = settled.get(String(w._id)) || null;
    return {
      ...w,
      category: w.category || 'LABOUR',
      group: w.group || 'WORK',
      payType: w.payType || 'MONTHLY',
      entries: byWorker.get(String(w._id)) || [],
      locked: Boolean(settledUpTo && key <= settledUpTo),
      settledUpTo,
    };
  });
}

/**
 * Saves a day's attendance in one go. A worker who already has leave on that date
 * does not get a second leave record; money taken is always added.
 */
async function saveDay(contractorId, { date, items }) {
  const ids = items.map((i) => new mongoose.Types.ObjectId(i.workerId));
  const [workers, existingLeave, settled] = await Promise.all([
    Worker.find({ _id: mongoose.trusted({ $in: ids }), contractorId }).select('_id name payType').lean(),
    WorkEntry.find({ contractorId, workerId: mongoose.trusted({ $in: ids }), type: 'LEAVE', date: mongoose.trusted({ $gte: date, $lt: addDays(date, 1) }) })
      .select('workerId')
      .lean(),
    settledUpToByWorker(ids),
  ]);
  const known = new Map(workers.map((w) => [String(w._id), w.name]));
  const payTypeOf = new Map(workers.map((w) => [String(w._id), w.payType || 'MONTHLY']));
  const missing = items.filter((i) => !known.has(i.workerId));
  if (missing.length) throw ApiError.notFound('One or more workers no longer exist. Reload the page.');

  const key = toDateKey(date);
  const locked = items.filter((i) => settled.get(i.workerId) && key <= settled.get(i.workerId));
  if (locked.length) {
    throw new ApiError(409, `Already paid for this date: ${locked.map((i) => known.get(i.workerId)).join(', ')}.`, undefined, 'PERIOD_LOCKED');
  }

  const wrongQuantity = items.filter((i) => i.quantity !== null && !['PER_UNIT', 'PER_TASK'].includes(payTypeOf.get(i.workerId)));
  if (wrongQuantity.length) {
    throw ApiError.badRequest(`Quantities are only for workers paid per unit or per piece: ${wrongQuantity.map((i) => known.get(i.workerId)).join(', ')}.`);
  }

  const hasLeave = new Set(existingLeave.map((e) => String(e.workerId)));
  const docs = [];
  let skippedLeave = 0;
  for (const item of items) {
    if (item.leave) {
      if (hasLeave.has(item.workerId)) skippedLeave += 1;
      else docs.push({ contractorId, workerId: item.workerId, date, type: 'LEAVE', leaveDuration: item.leave, reason: item.reason, amount: null });
    }
    if (item.quantity !== null) {
      const type = payTypeOf.get(item.workerId) === 'PER_TASK' ? 'TASK' : 'QUANTITY';
      docs.push({ contractorId, workerId: item.workerId, date, type, reason: item.reason, quantity: item.quantity, amount: null });
    }
    if (item.amount !== null) docs.push({ contractorId, workerId: item.workerId, date, type: 'MONEY_TAKEN', reason: item.reason, amount: item.amount });
  }
  const created = docs.length ? await insertAll(docs) : [];
  return {
    leaveSaved: created.filter((d) => d.type === 'LEAVE').length,
    moneySaved: created.filter((d) => d.type === 'MONEY_TAKEN').length,
    quantitySaved: created.filter((d) => d.type === 'QUANTITY' || d.type === 'TASK').length,
    skippedLeave,
  };
}

module.exports = { getDay, saveDay };
