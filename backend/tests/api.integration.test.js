// End-to-end API tests against a real MongoDB.
// Skipped unless TEST_MONGO_URI is set. Use a throwaway database: it is dropped at the end.
//   TEST_MONGO_URI=mongodb://127.0.0.1:27017/cwm_test npm test
process.env.NODE_ENV = 'test';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const uri = process.env.TEST_MONGO_URI;

describe('REST API (integration)', { skip: !uri && 'set TEST_MONGO_URI to run' }, () => {
  let server;
  let base;
  const tokens = {}; // admin, a, b
  let as = 'a'; // whose token `call` uses

  const call = async (method, path, body, { who = as } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (who && tokens[who]) headers.Authorization = `Bearer ${tokens[who]}`;
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const type = res.headers.get('content-type') || '';
    return { status: res.status, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()), headers: res.headers };
  };
  const anon = (method, path, body) => call(method, path, body, { who: null });
  const admin = (method, path, body) => call(method, path, body, { who: 'admin' });
  const addWorker = async (overrides = {}) =>
    (await call('POST', '/workers', { name: 'Ravi', village: 'Basar', phone: '9876543210', monthlySalary: 15000, ...overrides })).body.data;
  const addEntry = (workerId, body) => call('POST', `/workers/${workerId}/entries`, body);
  const entriesOf = async (workerId) => (await call('GET', `/workers/${workerId}/entries?limit=100`)).body.data;
  const calc = (workerId, startDate, endDate) => call('POST', `/workers/${workerId}/calculate`, { startDate, endDate });
  const save = async (workerId, startDate, endDate) => (await call('POST', `/workers/${workerId}/calculations`, { startDate, endDate })).body.data;
  const pay = (calcId, body) => call('POST', `/calculations/${calcId}/payment`, { paidOn: '2026-12-01', method: 'CASH', ...body });
  const contractorA = { name: 'Raju Constructions', username: 'raju', phone: '9000000001', email: 'raju@example.com', credentialType: 'PIN', secret: '4826' };
  const contractorB = { name: 'Suresh Builders', username: 'suresh', phone: '9000000002', credentialType: 'PASSWORD', secret: 'suresh-pass-1' };

  before(async () => {
    const app = require('../app');
    const { connectDB } = require('../config/db');
    await connectDB(uri);
    await mongoose.connection.dropDatabase();
    await Promise.all(['Worker', 'WorkEntry', 'SalaryCalculation', 'User', 'Session', 'Setting', 'AuthTicket'].map((n) => mongoose.model(n).syncIndexes()));
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    base = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  describe('accounts', () => {
    test('only health and sign-in are public', async () => {
      assert.equal((await anon('GET', '/health')).status, 200);
      const r = await anon('GET', '/workers');
      assert.equal(r.status, 401);
      assert.equal(r.body.code, 'AUTH_REQUIRED');
      const status = (await anon('GET', '/auth/status')).body.data;
      assert.equal(status.setupRequired, true);
      assert.equal(status.signupMode, 'APPROVAL');
    });

    test('first run creates the admin; a second admin is refused', async () => {
      const r = await anon('POST', '/auth/setup', { username: 'Owner', credentialType: 'PASSWORD', secret: 'owner-pass-1' });
      assert.equal(r.status, 201);
      assert.equal(r.body.data.user.role, 'ADMIN');
      tokens.admin = r.body.data.token;
      assert.equal((await anon('POST', '/auth/setup', { username: 'other', credentialType: 'PIN', secret: '1111' })).status, 409);
      assert.equal((await anon('GET', '/auth/status')).body.data.setupRequired, false);
    });

    test('the admin cannot open worker data; contractors cannot open the admin area', async () => {
      assert.equal((await admin('GET', '/workers')).status, 403);
      assert.equal((await anon('GET', '/admin/contractors')).status, 401);
    });

    test('approval mode: sign-up waits; the right PIN reveals "pending", a wrong one does not', async () => {
      const r = await anon('POST', '/auth/signup', contractorA);
      assert.equal(r.status, 201);
      assert.equal(r.body.data.status, 'PENDING');
      assert.equal(r.body.data.token, undefined);
      assert.equal((await anon('POST', '/auth/login', { identifier: 'raju', secret: '0000' })).body.code, 'BAD_CREDENTIALS');
      const pending = await anon('POST', '/auth/login', { identifier: 'raju', secret: '4826' });
      assert.equal(pending.status, 403);
      assert.equal(pending.body.code, 'ACCOUNT_PENDING');
    });

    test('duplicate phone, username or email are refused with a clear field error', async () => {
      const phone = await anon('POST', '/auth/signup', { ...contractorB, phone: contractorA.phone });
      assert.equal(phone.status, 409);
      assert.ok(phone.body.errors.phone);
      assert.ok((await anon('POST', '/auth/signup', { ...contractorB, username: 'RAJU' })).body.errors.username);
      assert.ok((await anon('POST', '/auth/signup', { ...contractorB, email: 'Raju@Example.com' })).body.errors.email);
      assert.equal((await anon('POST', '/auth/signup', { ...contractorB, phone: '12' })).status, 400);
    });

    test('the admin approves; the contractor signs in with phone, email or username', async () => {
      const list = (await admin('GET', '/admin/contractors?status=PENDING')).body;
      assert.equal(list.meta.counts.PENDING, 1);
      const id = list.data[0].id;
      assert.equal((await admin('POST', `/admin/contractors/${id}/approve`)).body.data.status, 'ACTIVE');
      for (const identifier of ['+91 90000 00001', 'RAJU@example.com', 'Raju']) {
        const r = await anon('POST', '/auth/login', { identifier, secret: '4826' });
        assert.equal(r.status, 200, identifier);
        tokens.a = r.body.data.token;
      }
      assert.equal((await call('GET', '/auth/me')).body.data.name, 'Raju Constructions');
    });

    test('the admin can create an account directly; sign-up modes work', async () => {
      const created = await admin('POST', '/admin/contractors', contractorB);
      assert.equal(created.status, 201);
      tokens.b = (await anon('POST', '/auth/login', { identifier: '9000000002', secret: 'suresh-pass-1' })).body.data.token;
      assert.ok(tokens.b);

      await admin('PUT', '/admin/settings', { signupMode: 'OPEN' });
      const open = await anon('POST', '/auth/signup', { name: 'Open Co', username: 'openco', phone: '9000000003', credentialType: 'PIN', secret: '1234' });
      assert.equal(open.body.data.status, 'ACTIVE');
      assert.ok(open.body.data.token);

      await admin('PUT', '/admin/settings', { signupMode: 'ADMIN_ONLY' });
      assert.equal((await anon('POST', '/auth/signup', { name: 'X', username: 'xco', phone: '9000000004', credentialType: 'PIN', secret: '1234' })).status, 403);
      assert.equal((await anon('GET', '/auth/status')).body.data.signupMode, 'ADMIN_ONLY');
      await admin('PUT', '/admin/settings', { signupMode: 'APPROVAL' });
    });

    test('reject, delete, suspend and reactivate', async () => {
      await anon('POST', '/auth/signup', { name: 'Spam', username: 'spammer', phone: '9000000005', credentialType: 'PIN', secret: '1234' });
      const spam = (await admin('GET', '/admin/contractors?status=PENDING')).body.data.find((u) => u.username === 'spammer');
      await admin('POST', `/admin/contractors/${spam.id}/reject`);
      assert.equal((await anon('POST', '/auth/login', { identifier: 'spammer', secret: '1234' })).body.code, 'ACCOUNT_REJECTED');
      assert.equal((await admin('DELETE', `/admin/contractors/${spam.id}`)).status, 200);

      const b = (await admin('GET', '/admin/contractors?status=ACTIVE')).body.data.find((u) => u.username === 'suresh');
      const guarded = await admin('DELETE', `/admin/contractors/${b.id}`);
      assert.equal(guarded.status, 400, 'a used account needs its username and the admin password');
      assert.ok(guarded.body.errors.confirmUsername);
      await admin('POST', `/admin/contractors/${b.id}/suspend`);
      assert.equal((await call('GET', '/auth/me', undefined, { who: 'b' })).status, 401, 'suspension ends sessions');
      assert.equal((await anon('POST', '/auth/login', { identifier: 'suresh', secret: 'suresh-pass-1' })).body.code, 'ACCOUNT_SUSPENDED');
      await admin('POST', `/admin/contractors/${b.id}/reactivate`);
      tokens.b = (await anon('POST', '/auth/login', { identifier: 'suresh', secret: 'suresh-pass-1' })).body.data.token;
      assert.ok(tokens.b);
    });

    test('the admin can set a new PIN for a locked-out contractor', async () => {
      const b = (await admin('GET', '/admin/contractors')).body.data.find((u) => u.username === 'suresh');
      for (let i = 0; i < 5; i += 1) await anon('POST', '/auth/login', { identifier: 'suresh', secret: 'wrong-pass' });
      assert.equal((await anon('POST', '/auth/login', { identifier: 'suresh', secret: 'suresh-pass-1' })).status, 429);
      await admin('POST', `/admin/contractors/${b.id}/reset-secret`, { credentialType: 'PIN', secret: '7777' });
      const r = await anon('POST', '/auth/login', { identifier: 'suresh', secret: '7777' });
      assert.equal(r.status, 200);
      tokens.b = r.body.data.token;
    });

    test('profile: name and phone can change; phone stays unique', async () => {
      assert.equal((await call('PUT', '/auth/profile', { name: 'Raju & Sons' })).body.data.name, 'Raju & Sons');
      assert.equal((await call('PUT', '/auth/profile', { phone: '9000000002' })).status, 409);
    });

    test('changing the PIN signs out other devices but keeps this one', async () => {
      const other = (await anon('POST', '/auth/login', { identifier: 'raju', secret: '4826' })).body.data.token;
      assert.equal((await call('PUT', '/auth/credentials', { currentSecret: '9999', username: 'raju', credentialType: 'PIN', secret: '5050' })).status, 400);
      assert.equal((await call('PUT', '/auth/credentials', { currentSecret: '4826', username: 'raju', credentialType: 'PIN', secret: '5050' })).status, 200);
      assert.equal((await call('GET', '/auth/me')).status, 200);
      tokens.other = other;
      assert.equal((await call('GET', '/auth/me', undefined, { who: 'other' })).status, 401);
    });
  });

  describe('data isolation between contractors', () => {
    let aWorker;
    let aEntry;
    let aCalc;

    before(async () => {
      as = 'a';
      aWorker = await addWorker({ name: 'Ravi of Raju' });
      [aEntry] = (await addEntry(aWorker._id, { date: '2026-11-05', amount: 700 })).body.data;
      aCalc = await save(aWorker._id, '2026-11-01', '2026-11-30');
      as = 'b';
      await addWorker({ name: 'Mahesh of Suresh' });
      as = 'a';
    });

    test("each contractor lists only their own workers", async () => {
      const aNames = (await call('GET', '/workers', undefined, { who: 'a' })).body.data.map((w) => w.name);
      const bNames = (await call('GET', '/workers', undefined, { who: 'b' })).body.data.map((w) => w.name);
      assert.ok(aNames.includes('Ravi of Raju') && !aNames.includes('Mahesh of Suresh'));
      assert.ok(bNames.includes('Mahesh of Suresh') && !bNames.includes('Ravi of Raju'));
    });

    test("B cannot read, change or delete A's worker, records or calculations, even with the right ids", async () => {
      const b = (m, p, body) => call(m, p, body, { who: 'b' });
      const attempts = [
        b('GET', `/workers/${aWorker._id}`),
        b('PUT', `/workers/${aWorker._id}`, { name: 'Hacked' }),
        b('POST', `/workers/${aWorker._id}/archive`),
        b('DELETE', `/workers/${aWorker._id}`),
        b('GET', `/workers/${aWorker._id}/entries`),
        b('POST', `/workers/${aWorker._id}/entries`, { date: '2026-11-06', amount: 1 }),
        b('PUT', `/entries/${aEntry._id}`, { amount: 1 }),
        b('DELETE', `/entries/${aEntry._id}`),
        b('POST', `/workers/${aWorker._id}/calculate`, { startDate: '2026-12-01', endDate: '2026-12-31' }),
        b('POST', `/workers/${aWorker._id}/calculations`, { startDate: '2026-12-01', endDate: '2026-12-31' }),
        b('GET', `/workers/${aWorker._id}/calculations`),
        b('GET', `/calculations/${aCalc._id}`),
        b('POST', `/calculations/${aCalc._id}/payment`, { amount: 1, paidOn: '2026-12-01', method: 'CASH' }),
        b('DELETE', `/calculations/${aCalc._id}`),
        b('POST', '/attendance', { date: '2026-11-07', items: [{ workerId: aWorker._id, amount: 5 }] }),
      ];
      for (const r of await Promise.all(attempts)) assert.equal(r.status, 404, JSON.stringify(r.body));

      // Nothing of A's changed
      const w = (await call('GET', `/workers/${aWorker._id}`, undefined, { who: 'a' })).body.data;
      assert.equal(w.name, 'Ravi of Raju');
      assert.equal(w.status, 'ACTIVE');
      assert.equal((await entriesOf(aWorker._id)).length, 1);
      assert.equal((await call('GET', `/calculations/${aCalc._id}`, undefined, { who: 'a' })).body.data.payment, null);
    });

    test("attendance and Excel export contain only the contractor's own data", async () => {
      const day = (await call('GET', '/attendance?date=2026-11-07', undefined, { who: 'b' })).body.data.map((w) => w.name);
      assert.ok(!day.includes('Ravi of Raju'));
      const xlsx = (await call('GET', '/export/excel', undefined, { who: 'b' })).body;
      require('fs').writeFileSync('/tmp/cwm-export-b.xlsx', xlsx);
      const zlib = require('zlib');
      // Find the Workers sheet inside the zip and check A's worker is absent.
      const text = xlsx.toString('latin1');
      const idx = text.indexOf('xl/worksheets/sheet1.xml');
      assert.ok(idx > 0);
      const header = xlsx.lastIndexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), idx);
      const nameLen = xlsx.readUInt16LE(header + 26);
      const extraLen = xlsx.readUInt16LE(header + 28);
      const size = xlsx.readUInt32LE(header + 18);
      const sheet = zlib.inflateRawSync(xlsx.subarray(header + 30 + nameLen + extraLen, header + 30 + nameLen + extraLen + size)).toString();
      assert.ok(sheet.includes('Mahesh of Suresh'));
      assert.ok(!sheet.includes('Ravi of Raju'));
    });
  });

  describe('forgot PIN by email (per account)', () => {
    const { outbox } = require('../services/mailService');
    const lastCode = () => (outbox[outbox.length - 1].text.match(/\b(\d{6})\b/) || [])[1];
    const rewind = () => mongoose.model('User').updateMany({}, { 'codeSends.lastSentAt': new Date(Date.now() - 120000), 'codeSends.count': 0 });

    test('an unverified sign-up email cannot receive reset codes', async () => {
      as = 'a';
      const before = outbox.length;
      await anon('POST', '/auth/forgot', { email: 'raju@example.com' });
      assert.equal(outbox.length, before);
    });

    test('verify the email, then reset by code', async () => {
      await rewind();
      assert.equal((await call('POST', '/auth/recovery-email', { email: 'raju@example.com', currentSecret: '5050' })).status, 200);
      assert.equal((await call('POST', '/auth/recovery-email/verify', { code: lastCode() })).status, 200);
      assert.equal((await call('GET', '/auth/me')).body.data.emailVerified, true);
      assert.equal((await call('POST', '/auth/recovery-email', { email: 'raju@example.com', currentSecret: '7777' }, { who: 'b' })).status, 409, "B cannot claim A's email");

      await rewind();
      await anon('POST', '/auth/forgot', { email: 'RAJU@example.com' });
      assert.match(outbox[outbox.length - 1].text, /username is: raju/);
      const r = await anon('POST', '/auth/reset', { email: 'raju@example.com', code: lastCode(), credentialType: 'PIN', secret: '4826' });
      assert.equal(r.status, 200);
      tokens.a = r.body.data.token;
      assert.equal((await anon('POST', '/auth/login', { identifier: '9000000001', secret: '4826' })).status, 200);
    });

    test('wrong codes are limited and do not leak', async () => {
      await rewind();
      await anon('POST', '/auth/forgot', { email: 'raju@example.com' });
      const real = lastCode();
      const bad = real === '123456' ? '654321' : '123456';
      for (let i = 0; i < 5; i += 1) await anon('POST', '/auth/reset', { email: 'raju@example.com', code: bad, credentialType: 'PIN', secret: '1111' });
      assert.match((await anon('POST', '/auth/reset', { email: 'raju@example.com', code: real, credentialType: 'PIN', secret: '1111' })).body.message, /Too many wrong codes/);
      const same = await anon('POST', '/auth/forgot', { email: 'nobody@example.com' });
      assert.equal(same.status, 200);
    });
  });

  describe('workers and records (contractor A)', () => {
    before(() => {
      as = 'a';
    });

    test('add, edit, list hides pay and phone', async () => {
      const a = await addWorker({ name: 'Ravi' });
      const list = (await call('GET', '/workers')).body;
      assert.equal(list.data[0].monthlySalary, undefined);
      assert.equal(list.data[0].phone, undefined);
      await addEntry(a._id, { date: '2026-11-01', leave: 'FULL' });
      const upd = await call('PUT', `/workers/${a._id}`, { monthlySalary: 18000 });
      assert.equal(upd.body.data.monthlySalary, 18000);
      assert.equal((await entriesOf(a._id)).length, 1);
    });

    test('daily-rate workers and archiving', async () => {
      const w = await addWorker({ name: 'Daily Das', payType: 'DAILY', dailyRate: 700, monthlySalary: undefined });
      assert.equal(w.payType, 'DAILY');
      await call('POST', `/workers/${w._id}/archive`);
      assert.ok(!(await call('GET', '/workers')).body.data.some((x) => x._id === w._id));
      assert.ok((await call('GET', '/workers?status=INACTIVE')).body.data.some((x) => x._id === w._id));
    });

    test('leave, money and extra pay on one date; edit and delete only the chosen record', async () => {
      const w = await addWorker();
      const all = await addEntry(w._id, { date: '2026-11-28', leave: 'HALF', amount: 500, extraPay: 200 });
      assert.deepEqual(all.body.data.map((e) => e.type).sort(), ['EXTRA_PAY', 'LEAVE', 'MONEY_TAKEN']);
      const money = all.body.data.find((e) => e.type === 'MONEY_TAKEN');
      assert.equal((await call('PUT', `/entries/${money._id}`, { amount: 450 })).body.data.amount, 450);
      assert.equal((await call('DELETE', `/entries/${money._id}`)).status, 200);
      assert.equal((await entriesOf(w._id)).length, 2);
      assert.equal((await addEntry(w._id, { date: '2026-11-28' })).status, 400);
    });
  });

  describe('salary, payments and carry-forward (contractor A)', () => {
    test('original rules still hold', async () => {
      const w = await addWorker({ monthlySalary: 15000 });
      await addEntry(w._id, { date: '2026-11-10', leave: 'FULL' });
      await addEntry(w._id, { date: '2026-11-10', leave: 'FULL' });
      await addEntry(w._id, { date: '2026-11-20', leave: 'FULL' });
      await addEntry(w._id, { date: '2026-11-05', amount: 1000 });
      await addEntry(w._id, { date: '2026-11-15', amount: 250 });
      await addEntry(w._id, { date: '2026-11-15', amount: 250 });
      await addEntry(w._id, { date: '2026-10-31', amount: 9999, leave: 'FULL' });
      const r = (await calc(w._id, '2026-11-01', '2026-11-30')).body.data;
      assert.deepEqual([r.totalDays, r.leaveDays, r.workingDays, r.salaryEarned, r.totalMoneyTaken, r.finalSettlement], [30, 2, 28, 14000, 1500, 12500]);
    });

    test('pay part, carry the rest, lock the period, undo', async () => {
      const w = await addWorker({ monthlySalary: 15000 });
      const [leaveEntry] = (await addEntry(w._id, { date: '2026-11-10', leave: 'FULL' })).body.data;
      await addEntry(w._id, { date: '2026-11-05', amount: 1500 });
      const nov = await save(w._id, '2026-11-01', '2026-11-30');
      assert.equal(nov.finalSettlement, 13000);
      assert.equal((await pay(nov._id, { amount: 12500, method: 'UPI' })).body.data.payment.remainingBalance, 500);
      assert.equal((await call('DELETE', `/entries/${leaveEntry._id}`)).body.code, 'PERIOD_LOCKED');
      assert.equal((await calc(w._id, '2026-12-01', '2026-12-30')).body.data.previousBalance, 500);
      assert.equal((await call('DELETE', `/calculations/${nov._id}/payment`)).status, 200);
    });

    test('a stale saved calculation cannot be paid', async () => {
      const w = await addWorker({ monthlySalary: 15000 });
      const c = await save(w._id, '2026-11-01', '2026-11-30');
      await addEntry(w._id, { date: '2026-11-12', leave: 'FULL' });
      assert.equal((await pay(c._id, { amount: 15000 })).body.code, 'STALE_CALCULATION');
    });
  });

  describe('home help: categories, groups, per-unit and per-task pay', () => {
    let maid;
    let milk;
    let washing;
    let mason;

    before(async () => {
      as = 'a';
      maid = (await call('POST', '/workers', { name: 'Lakshmi', category: 'MAID', payType: 'MONTHLY', monthlySalary: 4500 })).body.data;
      milk = (await call('POST', '/workers', { name: 'Yadagiri', category: 'MILK', payType: 'PER_UNIT', unitName: 'litre', unitRate: 60, dailyQuantity: 1.5 })).body.data;
      washing = (await call('POST', '/workers', { name: 'Ramulu', category: 'WASHING', payType: 'PER_TASK', taskName: 'clothes', taskRate: 10 })).body.data;
      mason = (await call('POST', '/workers', { name: 'Narsimha', village: 'Basar', category: 'MASON', monthlySalary: 18000 })).body.data;
    });

    test('home help needs no village; groups are set from the category', async () => {
      assert.equal(maid.group, 'HOME');
      assert.equal(milk.group, 'HOME');
      assert.equal(mason.group, 'WORK');
      assert.equal((await call('POST', '/workers', { name: 'No village', category: 'LABOUR', monthlySalary: 1000 })).status, 400);
    });

    test('the list filters by group and counts both; pay stays private', async () => {
      const home = (await call('GET', '/workers?group=HOME')).body;
      assert.deepEqual(home.data.map((w) => w.name).sort(), ['Lakshmi', 'Ramulu', 'Yadagiri']);
      assert.equal(home.data[0].unitRate, undefined);
      assert.equal(home.data.find((w) => w.name === 'Yadagiri').category, 'MILK');
      const work = (await call('GET', '/workers?group=WORK')).body.data.map((w) => w.name);
      assert.ok(work.includes('Narsimha') && !work.includes('Lakshmi'));
      const all = (await call('GET', '/workers')).body;
      assert.equal(all.meta.counts.groups.HOME, 3);
      assert.ok(all.meta.counts.groups.WORK >= 1);
    });

    test('milk: usual quantity, a skipped day, an extra on one day, an advance', async () => {
      await addEntry(milk._id, { date: '2026-11-05', leave: 'FULL', reason: 'Went to village' });
      await addEntry(milk._id, { date: '2026-11-10', quantity: 2.5 });
      await addEntry(milk._id, { date: '2026-11-15', amount: 100 });
      const r = (await calc(milk._id, '2026-11-01', '2026-11-30')).body.data;
      assert.equal(r.payType, 'PER_UNIT');
      assert.equal(r.unitName, 'litre');
      assert.equal(r.totalQuantity, 44.5); // 45 - 1.5 (skipped) + 1 (2.5 instead of 1.5)
      assert.equal(r.skippedDays, 1);
      assert.equal(r.salaryEarned, 2670);
      assert.equal(r.finalSettlement, 2570);
      assert.equal(r.group, 'HOME');
    });

    test('washing: pieces x price', async () => {
      await addEntry(washing._id, { date: '2026-11-03', quantity: 25 });
      await addEntry(washing._id, { date: '2026-11-17', quantity: 18, reason: 'bedsheets' });
      const r = (await calc(washing._id, '2026-11-01', '2026-11-30')).body.data;
      assert.equal(r.totalTasks, 43);
      assert.equal(r.salaryEarned, 430);
      assert.equal(r.taskName, 'clothes');
    });

    test('quantities are refused for salaried workers, and record types must fit the worker', async () => {
      const r = await addEntry(maid._id, { date: '2026-11-05', quantity: 2 });
      assert.equal(r.status, 400);
      const [m] = (await addEntry(maid._id, { date: '2026-11-06', amount: 200 })).body.data;
      assert.equal((await call('PUT', `/entries/${m._id}`, { type: 'QUANTITY', quantity: 2 })).status, 400);
      const [q] = (await addEntry(milk._id, { date: '2026-11-20', quantity: 1 })).body.data;
      assert.equal((await call('PUT', `/entries/${q._id}`, { quantity: 3 })).body.data.quantity, 3);
    });

    test('a milk bill can be part-paid and carries into next month like a salary', async () => {
      const nov = await save(milk._id, '2026-11-01', '2026-11-30');
      assert.equal(nov.totalQuantity, 46); // 44.5 + 1.5 (3 L instead of the usual 1.5 on the 20th)
      const paid = await pay(nov._id, { amount: nov.finalSettlement - 90 });
      assert.equal(paid.body.data.payment.remainingBalance, 90);
      const dec = (await calc(milk._id, '2026-12-01', '2026-12-31')).body.data;
      assert.equal(dec.previousBalance, 90);
      assert.equal(dec.totalQuantity, 46.5);
      assert.equal(dec.finalSettlement, 46.5 * 60 + 90);
    });

    test('Today page: quantities for milk and washing, absence for the maid', async () => {
      const day = (await call('GET', '/attendance?date=2026-12-02')).body.data;
      const row = day.find((w) => w.name === 'Yadagiri');
      assert.equal(row.payType, 'PER_UNIT');
      assert.equal(row.dailyQuantity, 1.5);
      const r = await call('POST', '/attendance', {
        date: '2026-12-02',
        items: [
          { workerId: milk._id, quantity: 2 },
          { workerId: washing._id, quantity: 12 },
          { workerId: maid._id, leave: 'FULL' },
        ],
      });
      assert.equal(r.status, 201);
      assert.equal(r.body.data.quantitySaved, 2);
      assert.equal(r.body.data.leaveSaved, 1);
      assert.equal((await call('POST', '/attendance', { date: '2026-12-02', items: [{ workerId: mason._id, quantity: 5 }] })).status, 400);
    });

    test('Excel shows group and category', async () => {
      const xlsx = (await call('GET', '/export/excel')).body;
      require('fs').writeFileSync('/tmp/cwm-export-home.xlsx', xlsx);
      assert.equal(xlsx.subarray(0, 2).toString(), 'PK');
    });
  });

  describe('moving data from the single-contractor version', () => {
    test('the old login becomes a contractor that owns all old records', async () => {
      const { runMigrations } = require('../services/migrationService');
      const { hashSecret } = require('../utils/auth');
      const db = mongoose.connection.db;
      await db.collection('admins').insertOne({ singleton: 'contractor', username: 'oldboss', credentialType: 'PIN', secretHash: await hashSecret('2468'), recoveryEmail: 'old@example.com' });
      const orphan = await db.collection('workers').insertOne({ name: 'Old Worker', village: 'Basar', phone: '', monthlySalary: 9000, createdAt: new Date(), updatedAt: new Date() });
      await db.collection('workentries').insertOne({ workerId: orphan.insertedId, date: new Date(Date.UTC(2026, 10, 3)), type: 'LEAVE', reason: '', amount: null });

      const summary = await runMigrations({ log: () => {} });
      assert.equal(summary.migratedLogin, 'oldboss');
      assert.equal(summary.assigned, 2);
      assert.equal(await db.collection('admins').countDocuments(), 0);

      const login = await anon('POST', '/auth/login', { identifier: 'oldboss', secret: '2468' });
      assert.equal(login.status, 200);
      tokens.old = login.body.data.token;
      const workers = (await call('GET', '/workers', undefined, { who: 'old' })).body.data;
      assert.deepEqual(workers.map((w) => w.name), ['Old Worker']);
      assert.equal(workers[0].category, 'LABOUR', 'old workers become construction labour');
      assert.equal(workers[0].group, 'WORK');
      assert.equal((await call('GET', '/auth/me', undefined, { who: 'old' })).body.data.emailVerified, true);
      assert.equal((await runMigrations({ log: () => {} })).assigned, 0, 'running again changes nothing');
    });
  });

  describe('sign in with Google', () => {
    const http = require('http');
    const { generateKeyPair, exportJWK, SignJWT } = require('jose');
    const CLIENT = 'test-client.apps.googleusercontent.com';
    let keys;
    let otherKeys;
    let jwksServer;

    before(async () => {
      keys = await generateKeyPair('RS256');
      otherKeys = await generateKeyPair('RS256');
      const jwk = { ...(await exportJWK(keys.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
      jwksServer = http.createServer((req, res) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ keys: [jwk] }));
      });
      await new Promise((r) => jwksServer.listen(0, '127.0.0.1', r));
      process.env.GOOGLE_CLIENT_ID = CLIENT;
      process.env.GOOGLE_JWKS_URL = `http://127.0.0.1:${jwksServer.address().port}/certs`;
    });
    after(() => {
      delete process.env.GOOGLE_CLIENT_ID;
      jwksServer.close();
    });

    const nonce = async () => (await anon('POST', '/auth/google/nonce')).body.data.nonce;
    const idToken = async ({ sub, email, verified = true, n, aud = CLIENT, iss = 'https://accounts.google.com', exp = '10m', key, kid = 'test-key', name = 'Google Person' } = {}) =>
      new SignJWT({ email, email_verified: verified, name, ...(n === null ? {} : { nonce: n ?? (await nonce()) }) })
        .setProtectedHeader({ alg: 'RS256', kid })
        .setSubject(sub)
        .setIssuer(iss)
        .setAudience(aud)
        .setIssuedAt()
        .setExpirationTime(exp)
        .sign(key || keys.privateKey);
    const google = async (opts) => anon('POST', '/auth/google', { credential: await idToken(opts) });

    test('the server tells the app its Client ID', async () => {
      assert.equal((await anon('GET', '/auth/status')).body.data.googleClientId, CLIENT);
    });

    test('forged, mis-addressed, expired, replayed or unverified tokens are all rejected', async () => {
      const base = { sub: 'g-x', email: 'x@gmail.com' };
      const cases = {
        'signed by another key': await google({ ...base, key: otherKeys.privateKey }),
        'for another app': await google({ ...base, aud: 'someone-else.apps.googleusercontent.com' }),
        'not issued by Google': await google({ ...base, iss: 'https://evil.example.com' }),
        expired: await google({ ...base, exp: Math.floor(Date.now() / 1000) - 3600 }),
        'no nonce': await google({ ...base, n: null }),
        'nonce this server never issued': await google({ ...base, n: 'x'.repeat(43) }),
        'not a token': await anon('POST', '/auth/google', { credential: 'abc.def' }),
      };
      for (const [why, r] of Object.entries(cases)) {
        assert.equal(r.status, 401, why);
        assert.equal(r.body.code, 'GOOGLE_INVALID', why);
      }
      // "alg: none" token
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const body = Buffer.from(JSON.stringify({ ...base, aud: CLIENT, iss: 'https://accounts.google.com', exp: 9999999999, nonce: await nonce() })).toString('base64url');
      assert.equal((await anon('POST', '/auth/google', { credential: `${header}.${body}.` })).body.code, 'GOOGLE_INVALID');

      const unverified = await google({ ...base, verified: false });
      assert.equal(unverified.body.code, 'GOOGLE_EMAIL_UNVERIFIED');

      const token = await idToken({ sub: 'g-replay', email: 'replay@gmail.com' });
      assert.equal((await anon('POST', '/auth/google', { credential: token })).status, 200);
      assert.equal((await anon('POST', '/auth/google', { credential: token })).body.code, 'GOOGLE_INVALID', 'a token works only once');
    });

    test('new Google user: completes sign-up, waits for approval, then signs in with Google', async () => {
      const first = (await google({ sub: 'g-new', email: 'NewPerson@gmail.com', name: 'New Person' })).body.data;
      assert.equal(first.needsSignup, true);
      assert.deepEqual(first.profile, { name: 'New Person', email: 'newperson@gmail.com' });

      const form = { signupTicket: first.signupTicket, name: 'New Person Works', phone: '9000000001', username: 'newperson', credentialType: 'PIN', secret: '8642' };
      const dup = await anon('POST', '/auth/google/signup', form);
      assert.equal(dup.status, 409, 'phone already used by raju');
      const done = await anon('POST', '/auth/google/signup', { ...form, phone: '9000000077' });
      assert.equal(done.status, 201, 'the same ticket still works after fixing the form');
      assert.equal(done.body.data.status, 'PENDING');
      assert.equal((await anon('POST', '/auth/google/signup', { ...form, phone: '9000000078', username: 'again' })).body.code, 'GOOGLE_SIGNUP_EXPIRED', 'ticket used up');

      assert.equal((await google({ sub: 'g-new', email: 'newperson@gmail.com' })).body.code, 'ACCOUNT_PENDING');
      const id = (await admin('GET', '/admin/contractors?status=PENDING')).body.data.find((u) => u.username === 'newperson').id;
      await admin('POST', `/admin/contractors/${id}/approve`);
      const ok = (await google({ sub: 'g-new', email: 'newperson@gmail.com' })).body.data;
      assert.ok(ok.token);
      assert.equal(ok.user.googleLinked, true);
      assert.equal(ok.user.emailVerified, true);
      assert.equal((await anon('POST', '/auth/login', { identifier: '9000000077', secret: '8642' })).status, 200, 'backup PIN works too');
    });

    test('never attaches Google to an existing account just because the email matches', async () => {
      const r = await google({ sub: 'g-raju', email: 'raju@example.com' });
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'GOOGLE_NOT_LINKED');
    });

    test('a signed-in contractor connects Google; it then signs them in; nobody else can claim it', async () => {
      as = 'a';
      const link = await call('POST', '/auth/google/link', { credential: await idToken({ sub: 'g-raju', email: 'raju@example.com' }) });
      assert.equal(link.status, 200);
      assert.equal(link.body.data.googleLinked, true);
      const signIn = (await google({ sub: 'g-raju', email: 'raju@example.com' })).body.data;
      assert.equal(signIn.user.username, 'raju');
      const steal = await call('POST', '/auth/google/link', { credential: await idToken({ sub: 'g-raju', email: 'raju@example.com' }) }, { who: 'b' });
      assert.equal(steal.body.code, 'GOOGLE_IN_USE');
    });

    test('suspension applies to Google sign-in too', async () => {
      const id = (await admin('GET', '/admin/contractors')).body.data.find((u) => u.username === 'raju').id;
      await admin('POST', `/admin/contractors/${id}/suspend`);
      assert.equal((await google({ sub: 'g-raju', email: 'raju@example.com' })).body.code, 'ACCOUNT_SUSPENDED');
      await admin('POST', `/admin/contractors/${id}/reactivate`);
      tokens.a = (await anon('POST', '/auth/login', { identifier: 'raju', secret: '4826' })).body.data.token;
    });

    test('disconnecting needs the PIN', async () => {
      assert.equal((await call('POST', '/auth/google/unlink', { currentSecret: '0000' })).status, 400);
      assert.equal((await call('POST', '/auth/google/unlink', { currentSecret: '4826' })).body.data.googleLinked, false);
      assert.equal((await google({ sub: 'g-raju', email: 'raju@example.com' })).body.code, 'GOOGLE_NOT_LINKED');
    });

    test('admin-only mode: Google cannot create new accounts', async () => {
      await admin('PUT', '/admin/settings', { signupMode: 'ADMIN_ONLY' });
      assert.equal((await google({ sub: 'g-closed', email: 'closed@gmail.com' })).body.code, 'SIGNUP_CLOSED');
      await admin('PUT', '/admin/settings', { signupMode: 'APPROVAL' });
    });

    test('without GOOGLE_CLIENT_ID the feature is simply off', async () => {
      const saved = process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
      assert.equal((await anon('GET', '/auth/status')).body.data.googleClientId, null);
      assert.equal((await anon('POST', '/auth/google/nonce')).body.code, 'GOOGLE_NOT_CONFIGURED');
      process.env.GOOGLE_CLIENT_ID = saved;
    });
  });

  describe('errors', () => {
    test('bad ids and missing fields', async () => {
      as = 'a';
      assert.equal((await call('GET', '/workers/not-an-id')).status, 400);
      assert.equal((await call('GET', `/workers/${new mongoose.Types.ObjectId()}`)).status, 404);
      assert.equal((await call('POST', '/workers', { name: 'x' })).status, 400);
    });
  });

  describe('deleting accounts', () => {
    const Models = () => ({
      Worker: mongoose.model('Worker'),
      WorkEntry: mongoose.model('WorkEntry'),
      SalaryCalculation: mongoose.model('SalaryCalculation'),
      Session: mongoose.model('Session'),
      User: mongoose.model('User'),
    });
    const owned = async (userId) => {
      const { Worker, WorkEntry, SalaryCalculation, Session } = Models();
      return {
        workers: await Worker.countDocuments({ contractorId: userId }),
        records: await WorkEntry.countDocuments({ contractorId: userId }),
        calculations: await SalaryCalculation.countDocuments({ contractorId: userId }),
        sessions: await Session.countDocuments({ userId }),
      };
    };
    // A fresh contractor with a worker, records and a saved calculation.
    async function makeContractor(username, phone) {
      const created = (await admin('POST', '/admin/contractors', { name: `${username} works`, username, phone, credentialType: 'PIN', secret: '7531' })).body.data;
      tokens[username] = (await anon('POST', '/auth/login', { identifier: username, secret: '7531' })).body.data.token;
      const w = (await call('POST', '/workers', { name: 'Temp', village: 'Basar', monthlySalary: 9000 }, { who: username })).body.data;
      await call('POST', `/workers/${w._id}/entries`, { date: '2026-11-03', leave: 'FULL', amount: 200 }, { who: username });
      await call('POST', `/workers/${w._id}/calculations`, { startDate: '2026-11-01', endDate: '2026-11-30' }, { who: username });
      return created;
    }

    test('a contractor deletes their own account: DELETE + PIN, then everything is gone', async () => {
      const me = await makeContractor('leaving', '9000000101');
      const before = await owned(me.id);
      assert.ok(before.workers === 1 && before.records === 2 && before.calculations === 1 && before.sessions === 1);
      const otherBefore = await owned((await call('GET', '/auth/me', undefined, { who: 'a' })).body.data.id);

      const noWord = await call('POST', '/auth/account/delete', { currentSecret: '7531' }, { who: 'leaving' });
      assert.equal(noWord.status, 400);
      assert.ok(noWord.body.errors.confirm);
      const wrongPin = await call('POST', '/auth/account/delete', { confirm: 'DELETE', currentSecret: '0000' }, { who: 'leaving' });
      assert.equal(wrongPin.status, 400);
      assert.ok(wrongPin.body.errors.currentSecret);
      assert.equal((await owned(me.id)).workers, 1, 'nothing deleted after a refused attempt');

      const ok = await call('POST', '/auth/account/delete', { confirm: 'delete', currentSecret: '7531' }, { who: 'leaving' });
      assert.equal(ok.status, 200);
      assert.deepEqual(ok.body.data.deleted, { account: 1, workers: 1, records: 2, calculations: 1 });
      assert.deepEqual(await owned(me.id), { workers: 0, records: 0, calculations: 0, sessions: 0 });
      assert.equal(await Models().User.exists({ _id: me.id }), null);
      assert.equal((await call('GET', '/workers', undefined, { who: 'leaving' })).status, 401, 'old token no longer works');
      assert.equal((await anon('POST', '/auth/login', { identifier: 'leaving', secret: '7531' })).status, 401);

      const otherAfter = await owned((await call('GET', '/auth/me', undefined, { who: 'a' })).body.data.id);
      assert.deepEqual(otherAfter, otherBefore, "another contractor's data is untouched");
    });

    test('the same phone and username can sign up again afterwards', async () => {
      const r = await anon('POST', '/auth/signup', { name: 'Back again', username: 'leaving', phone: '9000000101', credentialType: 'PIN', secret: '2468' });
      assert.equal(r.status, 201);
    });

    test('the admin deletes an active contractor: username + admin password', async () => {
      const victim = await makeContractor('removed', '9000000102');
      const wrongName = await admin('DELETE', `/admin/contractors/${victim.id}`, { confirmUsername: 'someone', currentSecret: 'owner-pass-1' });
      assert.ok(wrongName.body.errors.confirmUsername);
      const wrongPass = await admin('DELETE', `/admin/contractors/${victim.id}`, { confirmUsername: 'removed', currentSecret: 'nope' });
      assert.ok(wrongPass.body.errors.currentSecret);
      assert.equal((await owned(victim.id)).workers, 1);

      const ok = await admin('DELETE', `/admin/contractors/${victim.id}`, { confirmUsername: 'REMOVED', currentSecret: 'owner-pass-1' });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.data.deleted.workers, 1);
      assert.deepEqual(await owned(victim.id), { workers: 0, records: 0, calculations: 0, sessions: 0 });
      assert.equal((await call('GET', '/workers', undefined, { who: 'removed' })).status, 401, 'signed out everywhere');
      assert.equal((await admin('GET', '/admin/contractors')).body.data.some((c) => c.username === 'removed'), false);
    });

    test('suspended accounts can be deleted too; contractors cannot use admin deletion', async () => {
      const s2 = await makeContractor('paused', '9000000103');
      await admin('POST', `/admin/contractors/${s2.id}/suspend`);
      assert.equal((await admin('DELETE', `/admin/contractors/${s2.id}`, { confirmUsername: 'paused', currentSecret: 'owner-pass-1' })).status, 200);
      const someone = (await admin('GET', '/admin/contractors')).body.data.find((c) => c.username === 'raju');
      assert.equal((await call('DELETE', `/admin/contractors/${someone.id}`, { confirmUsername: 'raju', currentSecret: '4826' }, { who: 'a' })).status, 403);
    });

    test('the admin can delete their own account; the app returns to first-time setup, data stays', async () => {
      const contractorsBefore = (await admin('GET', '/admin/contractors')).body.data.length;
      const r = await admin('POST', '/auth/account/delete', { confirm: 'DELETE', currentSecret: 'owner-pass-1' });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.setupRequired, true);
      assert.equal((await anon('GET', '/auth/status')).body.data.setupRequired, true);
      assert.equal((await admin('GET', '/admin/contractors')).status, 401);
      assert.equal(await Models().User.countDocuments({ role: 'CONTRACTOR' }), contractorsBefore, 'contractor accounts stay');
      assert.equal((await call('GET', '/workers', undefined, { who: 'a' })).status, 200, 'contractors keep working');
      const again = await anon('POST', '/auth/setup', { username: 'NewOwner', credentialType: 'PASSWORD', secret: 'new-owner-pass' });
      assert.equal(again.status, 201, 'a new admin can be created with setup');
    });
  });

});
