// Schema-level checks that run without a database connection.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const WorkEntry = require('../models/WorkEntry');

const workerId = new mongoose.Types.ObjectId();
const contractorId = new mongoose.Types.ObjectId();
const date = new Date(Date.UTC(2026, 10, 28));

describe('WorkEntry schema', () => {
  test('a LEAVE entry has no amount', async () => {
    await new WorkEntry({ contractorId, workerId, date, type: 'LEAVE' }).validate();
    await assert.rejects(new WorkEntry({ contractorId, workerId, date, type: 'LEAVE', amount: 100 }).validate());
  });

  test('a MONEY_TAKEN entry needs a positive amount', async () => {
    await new WorkEntry({ contractorId, workerId, date, type: 'MONEY_TAKEN', amount: 100 }).validate();
    await assert.rejects(new WorkEntry({ contractorId, workerId, date, type: 'MONEY_TAKEN' }).validate());
    await assert.rejects(new WorkEntry({ contractorId, workerId, date, type: 'MONEY_TAKEN', amount: 0 }).validate());
  });

  test('there is no unique index on workerId + date', () => {
    const unique = WorkEntry.schema.indexes().filter(([, opts]) => opts && opts.unique);
    assert.equal(unique.length, 0);
  });
});

describe('ownership', () => {
  test('records cannot be saved without an owner', async () => {
    await assert.rejects(new WorkEntry({ workerId, date, type: 'LEAVE' }).validate(), /contractorId/);
  });
});
