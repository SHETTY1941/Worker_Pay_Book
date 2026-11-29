// Brings data from the single-contractor version into the multi-account version.
// Safe to run on every start: each step only acts on data that still needs it.
const mongoose = require('mongoose');
const User = require('../models/User');

const OWNED = ['workers', 'workentries', 'salarycalculations'];

async function collectionExists(db, name) {
  return (await db.listCollections({ name }, { nameOnly: true }).toArray()).length > 0;
}

async function runMigrations({ log = console.log } = {}) {
  const db = mongoose.connection.db;
  const summary = { migratedLogin: null, assigned: 0, removedSessions: 0, categorised: 0 };

  // 1. The old single login becomes the first contractor, with the same username and PIN.
  if (await collectionExists(db, 'admins')) {
    const legacy = await db.collection('admins').findOne({});
    if (legacy) {
      let owner = await User.findOne({ username: legacy.username });
      if (!owner) {
        owner = await User.create({
          role: 'CONTRACTOR',
          status: 'ACTIVE',
          name: legacy.username,
          username: legacy.username,
          email: legacy.recoveryEmail || undefined,
          emailVerified: Boolean(legacy.recoveryEmail),
          credentialType: legacy.credentialType,
          secretHash: legacy.secretHash,
          reviewedAt: new Date(),
        });
        summary.migratedLogin = owner.username;
        log(`Migration: your existing login "${owner.username}" is now a contractor account.`);
      }
      // 2. Everything without an owner belonged to that one login.
      for (const name of OWNED) {
        const { modifiedCount } = await db.collection(name).updateMany({ contractorId: { $exists: false } }, { $set: { contractorId: owner._id } });
        summary.assigned += modifiedCount;
      }
      if (summary.assigned) log(`Migration: ${summary.assigned} existing records now belong to "${owner.username}".`);
      await db.collection('admins').rename('admins_before_accounts', { dropTarget: true });
    }
  }

  // 3. Workers from before categories existed are construction labour in the Work group.
  if (await collectionExists(db, 'workers')) {
    const { modifiedCount } = await db.collection('workers').updateMany(
      { category: { $exists: false } },
      { $set: { category: 'LABOUR', group: 'WORK', categoryLabel: '' } }
    );
    summary.categorised = modifiedCount;
    if (modifiedCount) log(`Migration: ${modifiedCount} existing workers set to "Construction labour" (Work).`);
  }

  // 4. Old sessions pointed at the old login; those devices simply sign in again.
  if (await collectionExists(db, 'sessions')) {
    const { deletedCount } = await db.collection('sessions').deleteMany({ userId: { $exists: false } });
    summary.removedSessions = deletedCount;
  }
  return summary;
}

/** Records that still have no owner (data from a version that had no login at all). */
async function countUnassigned() {
  const db = mongoose.connection.db;
  const counts = {};
  for (const name of OWNED) counts[name] = await db.collection(name).countDocuments({ contractorId: { $exists: false } });
  return counts;
}

async function assignUnassigned(contractorId) {
  const db = mongoose.connection.db;
  const id = new mongoose.Types.ObjectId(String(contractorId));
  let assigned = 0;
  for (const name of OWNED) {
    const { modifiedCount } = await db.collection(name).updateMany({ contractorId: { $exists: false } }, { $set: { contractorId: id } });
    assigned += modifiedCount;
  }
  return { assigned };
}

module.exports = { runMigrations, countUnassigned, assignUnassigned };
