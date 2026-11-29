const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const SalaryCalculation = require('../models/SalaryCalculation');
const ApiError = require('../utils/ApiError');
const { runInTransaction } = require('../utils/transaction');
const { validateWorker } = require('../utils/validators');
const { getSettlementState } = require('./salaryService');

// Every function takes the signed-in contractor's id and only ever touches their workers.
// Workers saved before archiving existed have no status: they count as active.
const activeFilter = (contractorId) => ({ contractorId, status: mongoose.trusted({ $ne: 'INACTIVE' }) });
const inactiveFilter = (contractorId) => ({ contractorId, status: 'INACTIVE' });

/** Lists one status (active / inactive), optionally one group (WORK / HOME), with counts for the filters. */
async function listWorkers(contractorId, { status = 'ACTIVE', group = null } = {}) {
  const base = status === 'INACTIVE' ? inactiveFilter(contractorId) : activeFilter(contractorId);
  const filter = group === 'WORK' || group === 'HOME' ? { ...base, group } : base;
  const [workers, active, inactive, byGroup] = await Promise.all([
    // The dashboard only needs name, place and kind of worker; pay and phone are not sent.
    Worker.find(filter).select('name village status category categoryLabel group').sort({ name: 1 }).collation({ locale: 'en' }).lean(),
    Worker.countDocuments(activeFilter(contractorId)),
    Worker.countDocuments(inactiveFilter(contractorId)),
    Worker.aggregate([{ $match: base }, { $group: { _id: '$group', n: { $sum: 1 } } }]),
  ]);
  const groups = { WORK: 0, HOME: 0 };
  for (const row of byGroup) groups[row._id === 'HOME' ? 'HOME' : 'WORK'] += row.n;
  return {
    workers: workers.map((w) => ({ ...w, category: w.category || 'LABOUR', group: w.group || 'WORK' })),
    counts: { active, inactive, groups },
  };
}

/** Another contractor's worker id behaves exactly like one that does not exist. */
async function findOwned(contractorId, id) {
  const worker = await Worker.findOne({ _id: id, contractorId });
  if (!worker) throw ApiError.notFound('Worker not found.');
  return worker;
}

async function getWorker(contractorId, id) {
  const worker = (await findOwned(contractorId, id)).toObject();
  const settlement = await getSettlementState(id);
  return { ...worker, payType: worker.payType || 'MONTHLY', status: worker.status || 'ACTIVE', category: worker.category || 'LABOUR', group: worker.group || 'WORK', settlement };
}

async function createWorker(contractorId, body) {
  const { value, errors } = validateWorker(body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const worker = await Worker.create({ ...value, status: 'ACTIVE', contractorId });
  return worker.toObject();
}

/** Updates only the worker document. Entries reference the worker by id and are untouched. */
async function updateWorker(contractorId, id, body) {
  const worker = await findOwned(contractorId, id);
  const { value, errors } = validateWorker(body, {
    partial: true,
    existing: { payType: worker.payType || 'MONTHLY', category: worker.category || 'LABOUR', village: worker.village },
  });
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  worker.set(value);
  await worker.save();
  return worker.toObject();
}

/** Archive (INACTIVE) or restore (ACTIVE). Records and payments are kept either way. */
async function setStatus(contractorId, id, status) {
  const worker = await findOwned(contractorId, id);
  worker.status = status;
  worker.archivedAt = status === 'INACTIVE' ? new Date() : null;
  await worker.save();
  return worker.toObject();
}

/** Deletes the worker together with their entries and saved calculations. */
async function deleteWorker(contractorId, id) {
  await findOwned(contractorId, id);
  const owned = { workerId: id, contractorId };

  return runInTransaction(async (session) => {
    if (session) {
      const entries = await WorkEntry.deleteMany(owned, { session });
      const calcs = await SalaryCalculation.deleteMany(owned, { session });
      await Worker.deleteOne({ _id: id, contractorId }, { session });
      return { deletedEntries: entries.deletedCount, deletedCalculations: calcs.deletedCount };
    }
    // Without transactions, remove the worker first: if a later step fails, the leftover
    // records are unreachable orphans rather than a worker with silently missing history.
    await Worker.deleteOne({ _id: id, contractorId });
    const entries = await WorkEntry.deleteMany(owned);
    const calcs = await SalaryCalculation.deleteMany(owned);
    return { deletedEntries: entries.deletedCount, deletedCalculations: calcs.deletedCount };
  });
}

module.exports = { listWorkers, getWorker, createWorker, updateWorker, setStatus, deleteWorker, findOwned };
