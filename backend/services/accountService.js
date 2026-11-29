// Permanently erases one account and everything it owns.
// With MongoDB Atlas (a replica set) it all happens in one transaction: everything or nothing.
// Without transactions the order makes a failure safe to retry: devices are signed out first,
// the data next, and the account itself last, so a half-finished delete can simply be repeated.
const User = require('../models/User');
const Session = require('../models/Session');
const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const SalaryCalculation = require('../models/SalaryCalculation');
const ApiError = require('../utils/ApiError');
const { verifySecret } = require('../utils/auth');
const { runInTransaction } = require('../utils/transaction');

const CONFIRM_WORD = 'DELETE';

async function eraseAccount(userId) {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    await Session.deleteMany({ userId }, opts);
    const calculations = await SalaryCalculation.deleteMany({ contractorId: userId }, opts);
    const records = await WorkEntry.deleteMany({ contractorId: userId }, opts);
    const workers = await Worker.deleteMany({ contractorId: userId }, opts);
    const account = await User.deleteOne({ _id: userId }, opts);
    return {
      account: account.deletedCount,
      workers: workers.deletedCount,
      records: records.deletedCount,
      calculations: calculations.deletedCount,
    };
  });
}

/** How much an account owns (shown before deleting). */
async function countOwned(userId) {
  const [workers, records, calculations] = await Promise.all([
    Worker.countDocuments({ contractorId: userId }),
    WorkEntry.countDocuments({ contractorId: userId }),
    SalaryCalculation.countDocuments({ contractorId: userId }),
  ]);
  return { workers, records, calculations };
}

async function assertSecret(user, secret) {
  if (!(await verifySecret(String(secret || ''), user.secretHash))) {
    throw ApiError.badRequest('The password or PIN is wrong.', { currentSecret: 'This is not your current password or PIN.' });
  }
}

/** Signed-in user deletes their own account: type DELETE and enter the PIN / password. */
async function deleteOwnAccount(userId, { confirm, currentSecret } = {}) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  if (String(confirm || '').trim().toUpperCase() !== CONFIRM_WORD) {
    throw ApiError.badRequest(`Type ${CONFIRM_WORD} to confirm.`, { confirm: `Type ${CONFIRM_WORD} to confirm.` });
  }
  await assertSecret(user, currentSecret);
  const deleted = await eraseAccount(user._id);
  const setupRequired = user.role === 'ADMIN' && !(await User.exists({ role: 'ADMIN' }));
  return { role: user.role, deleted, setupRequired };
}

module.exports = { eraseAccount, countOwned, deleteOwnAccount, assertSecret, CONFIRM_WORD };
