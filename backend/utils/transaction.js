const mongoose = require('mongoose');

let warned = false;

function isTransactionUnsupported(err) {
  return (
    err &&
    (err.code === 20 ||
      err.codeName === 'IllegalOperation' ||
      /Transaction numbers are only allowed|replica set member or mongos/i.test(err.message || ''))
  );
}

/**
 * Runs `work(session)` inside a MongoDB transaction.
 * Transactions need a replica set (MongoDB Atlas always has one). On a standalone local
 * MongoDB they are unavailable, so `work(null)` is called instead and the caller is
 * responsible for its own clean-up on failure.
 */
async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    if (!isTransactionUnsupported(err)) throw err;
    if (!warned) {
      console.warn('MongoDB transactions are not available (standalone server). Using compensating writes instead.');
      warned = true;
    }
    return work(null);
  } finally {
    await session.endSession();
  }
}

module.exports = { runInTransaction, isTransactionUnsupported };
