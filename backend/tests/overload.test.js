// Overload protection: quick "busy" answers instead of a stuck or crashed server.
process.env.MAX_IN_FLIGHT_REQUESTS = '2';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { shedLoad, limitConcurrency, stats } = require('../middleware/overload');
const { validateDateRange } = require('../utils/validators');

function fakeRes() {
  const res = new EventEmitter();
  res.statusCode = 200;
  res.headers = {};
  res.set = (k, v) => {
    res.headers[k] = v;
    return res;
  };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}
const run = (mw, req) => {
  const res = fakeRes();
  let passed = false;
  mw(req, res, () => {
    passed = true;
  });
  return { res, passed };
};

describe('overload protection', () => {
  test('beyond the in-flight limit, new requests get a quick 503 busy with Retry-After', () => {
    const a = run(shedLoad, { path: '/workers' });
    const b = run(shedLoad, { path: '/workers' });
    assert.ok(a.passed && b.passed);
    const c = run(shedLoad, { path: '/workers' });
    assert.equal(c.passed, false);
    assert.equal(c.res.statusCode, 503);
    assert.equal(c.res.body.code, 'SERVER_BUSY');
    assert.equal(c.res.headers['Retry-After'], '2');
    assert.ok(run(shedLoad, { path: '/health' }).passed, 'the health check is always answered');
    a.res.emit('finish');
    b.res.emit('close');
    b.res.emit('finish'); // released only once
    assert.equal(stats().inFlight, 0);
    assert.ok(run(shedLoad, { path: '/workers' }).passed, 'capacity comes back when requests finish');
  });

  test('heavy work: one per account, and a global cap', () => {
    const mw = limitConcurrency(2);
    const u1 = run(mw, { user: { _id: 'u1' } });
    assert.ok(u1.passed);
    const again = run(mw, { user: { _id: 'u1' } });
    assert.equal(again.res.statusCode, 429);
    assert.equal(again.res.body.code, 'ALREADY_RUNNING');
    assert.ok(run(mw, { user: { _id: 'u2' } }).passed);
    assert.equal(run(mw, { user: { _id: 'u3' } }).res.statusCode, 503, 'third export waits');
    u1.res.emit('finish');
    assert.ok(run(mw, { user: { _id: 'u3' } }).passed);
  });

  test('a calculation period is limited to about 5 years', () => {
    assert.equal(validateDateRange({ startDate: '2022-01-01', endDate: '2026-12-31' }).errors, null);
    assert.ok(validateDateRange({ startDate: '1000-01-01', endDate: '9999-12-31' }).errors.endDate);
  });
});
