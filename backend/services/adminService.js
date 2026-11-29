const mongoose = require('mongoose');
const User = require('../models/User');
const Session = require('../models/Session');
const Setting = require('../models/Setting');
const Worker = require('../models/Worker');
const ApiError = require('../utils/ApiError');
const { hashSecret } = require('../utils/auth');
const { rethrowDuplicate } = require('../utils/duplicates');
const { publicUser } = require('./authService');
const notify = require('./notifyService');
const { countUnassigned, assignUnassigned } = require('./migrationService');
const account = require('./accountService');

const STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED'];

async function listContractors({ status }) {
  const filter = { role: 'CONTRACTOR', ...(STATUSES.includes(status) ? { status } : {}) };
  const [users, countRows] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).lean(),
    User.aggregate([{ $match: { role: 'CONTRACTOR' } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const workerCounts = await Worker.aggregate([
    { $match: { contractorId: mongoose.trusted({ $in: users.map((u) => u._id) }) } },
    { $group: { _id: '$contractorId', n: { $sum: 1 } } },
  ]);
  const byId = new Map(workerCounts.map((r) => [String(r._id), r.n]));
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const row of countRows) counts[row._id] = row.n;
  return {
    contractors: users.map((u) => ({ ...publicUser(u), createdAt: u.createdAt, lastLoginAt: u.lastLoginAt, workers: byId.get(String(u._id)) || 0 })),
    counts,
  };
}

async function getContractor(id) {
  const user = await User.findOne({ _id: id, role: 'CONTRACTOR' });
  if (!user) throw ApiError.notFound('Contractor not found.');
  return user;
}

async function createContractor(value) {
  try {
    const user = await User.create({
      role: 'CONTRACTOR',
      status: 'ACTIVE',
      name: value.name,
      username: value.username,
      phone: value.phone,
      email: value.email || undefined,
      credentialType: value.credentialType,
      secretHash: await hashSecret(value.secret),
      reviewedAt: new Date(),
    });
    return publicUser(user);
  } catch (err) {
    return rethrowDuplicate(err);
  }
}

const TRANSITIONS = {
  approve: { from: ['PENDING', 'REJECTED'], to: 'ACTIVE' },
  reject: { from: ['PENDING'], to: 'REJECTED' },
  suspend: { from: ['ACTIVE'], to: 'SUSPENDED' },
  reactivate: { from: ['SUSPENDED'], to: 'ACTIVE' },
};

async function changeStatus(id, action) {
  const rule = TRANSITIONS[action];
  if (!rule) throw ApiError.badRequest('Unknown action.');
  const user = await getContractor(id);
  if (!rule.from.includes(user.status)) {
    throw new ApiError(409, `Cannot ${action} an account that is ${user.status.toLowerCase()}.`, undefined, 'BAD_STATUS');
  }
  user.status = rule.to;
  user.reviewedAt = new Date();
  await user.save();
  if (rule.to !== 'ACTIVE') await Session.deleteMany({ userId: user._id });
  if (action === 'approve') notify.approved(user).catch(() => {});
  return publicUser(user);
}

/** The admin sets a new PIN/password for a contractor who is locked out. */
async function resetContractorSecret(id, { credentialType, secret }) {
  const user = await getContractor(id);
  user.credentialType = credentialType;
  user.secretHash = await hashSecret(secret);
  user.failedAttempts = 0;
  user.lockedUntil = null;
  await user.save();
  await Session.deleteMany({ userId: user._id });
  return publicUser(user);
}

/**
 * Permanently deletes a contractor account with all its workers, records and calculations.
 * Sign-ups that never got access (pending / rejected) go straight away; an account that has
 * been used needs its username typed and the admin's own password or PIN.
 */
async function deleteContractor(adminId, id, { confirmUsername, currentSecret } = {}) {
  const user = await getContractor(id);
  const neverUsed = ['PENDING', 'REJECTED'].includes(user.status);
  if (!neverUsed) {
    if (String(confirmUsername || '').trim().toLowerCase() !== user.username.toLowerCase()) {
      throw ApiError.badRequest('Type the username of the account to confirm.', { confirmUsername: `Type ${user.username} to confirm.` });
    }
    const adminUser = await User.findById(adminId);
    await account.assertSecret(adminUser, currentSecret);
  }
  const deleted = await account.eraseAccount(user._id);
  return { _id: user._id, deleted };
}

async function setSignupMode(signupMode) {
  if (!['OPEN', 'APPROVAL', 'ADMIN_ONLY'].includes(signupMode)) throw ApiError.badRequest('Unknown sign-up mode.');
  await Setting.findOneAndUpdate({ key: 'platform' }, { signupMode }, { upsert: true, setDefaultsOnInsert: true });
  return { signupMode };
}

async function assignOldData(contractorId) {
  await getContractor(contractorId);
  return assignUnassigned(contractorId);
}

module.exports = { listContractors, createContractor, changeStatus, resetContractorSecret, deleteContractor, setSignupMode, countUnassigned, assignOldData };
