const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const ApiError = require('../utils/ApiError');
const { runInTransaction } = require('../utils/transaction');
const { buildEntryDocs, validateEntryUpdate, quantityAllowed } = require('../utils/validators');
const { assertDateUnlocked } = require('./salaryService');

const MAX_PAGE_SIZE = 100;

async function assertWorkerExists(contractorId, workerId) {
  const exists = await Worker.exists({ _id: workerId, contractorId });
  if (!exists) throw ApiError.notFound('Worker not found.');
}

/** Newest date first; entries on the same date by most recently added. */
async function listEntries(contractorId, workerId, { page = 1, limit = 20 } = {}) {
  await assertWorkerExists(contractorId, workerId);
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), MAX_PAGE_SIZE);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);

  const [items, total] = await Promise.all([
    WorkEntry.find({ workerId, contractorId })
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    WorkEntry.countDocuments({ workerId, contractorId }),
  ]);

  return {
    items: items.map((e) => (e.type === 'LEAVE' && !e.leaveDuration ? { ...e, leaveDuration: 'FULL' } : e)),
    meta: { page: safePage, limit: safeLimit, total, totalPages: Math.max(Math.ceil(total / safeLimit), 1) },
  };
}

/** Inserts documents atomically: in a transaction when available, otherwise with clean-up. */
async function insertAll(docs) {
  for (const doc of docs) await new WorkEntry(doc).validate();
  return runInTransaction(async (session) => {
    if (session) {
      const created = await WorkEntry.insertMany(docs, { session });
      return created.map((d) => d.toObject());
    }
    const created = [];
    try {
      for (const doc of docs) created.push(await WorkEntry.create(doc));
      return created.map((d) => d.toObject());
    } catch (err) {
      if (created.length) await WorkEntry.deleteMany({ _id: mongoose.trusted({ $in: created.map((d) => d._id) }) });
      throw err;
    }
  });
}

/** One form submission -> up to three independent records (leave, money taken, extra pay). */
async function createEntries(contractorId, workerId, formValue) {
  const worker = await Worker.findOne({ _id: workerId, contractorId }).select('payType').lean();
  if (!worker) throw ApiError.notFound('Worker not found.');
  const payType = worker.payType || 'MONTHLY';
  if (formValue.quantity !== null && formValue.quantity !== undefined && !quantityAllowed(payType)) {
    throw ApiError.badRequest('Quantities are only for workers paid per unit or per piece.', { quantity: 'Not used for this worker.' });
  }
  await assertDateUnlocked(workerId, formValue.date);
  return insertAll(buildEntryDocs(workerId, formValue, payType).map((doc) => ({ ...doc, contractorId })));
}

/** Edits exactly one entry, found by its own id. Other entries on the same date are untouched. */
async function updateEntry(contractorId, entryId, body) {
  const entry = await WorkEntry.findOne({ _id: entryId, contractorId });
  if (!entry) throw ApiError.notFound('Entry not found.');

  const { value, errors } = validateEntryUpdate(body, entry);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  if (value.type === 'QUANTITY' || value.type === 'TASK') {
    const worker = await Worker.findOne({ _id: entry.workerId, contractorId }).select('payType').lean();
    const expected = worker?.payType === 'PER_TASK' ? 'TASK' : worker?.payType === 'PER_UNIT' ? 'QUANTITY' : null;
    if (value.type !== expected) throw ApiError.badRequest('This kind of record does not fit how the worker is paid.', { type: 'Not used for this worker.' });
  }

  await assertDateUnlocked(entry.workerId, entry.date);
  if (value.date) await assertDateUnlocked(entry.workerId, value.date);

  entry.set(value);
  await entry.save();
  return entry.toObject();
}

async function deleteEntry(contractorId, entryId) {
  const entry = await WorkEntry.findOne({ _id: entryId, contractorId }).lean();
  if (!entry) throw ApiError.notFound('Entry not found.');
  await assertDateUnlocked(entry.workerId, entry.date);
  await WorkEntry.deleteOne({ _id: entry._id, contractorId });
  return entry;
}

module.exports = { listEntries, createEntries, updateEntry, deleteEntry, insertAll };
