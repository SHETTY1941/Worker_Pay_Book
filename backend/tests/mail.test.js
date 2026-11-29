// Brevo HTTP sending, checked against a local fake of Brevo's API.
process.env.NODE_ENV = 'development';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

let server;
let received = [];
let respondWith = 201;

before(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, key: req.headers['api-key'], body: body ? JSON.parse(body) : null });
      res.writeHead(req.url === '/v3/account' ? (req.headers['api-key'] === 'good-key' ? 200 : 401) : respondWith, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ messageId: '<abc@brevo>' }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.BREVO_API_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.BREVO_API_KEY = 'good-key';
  process.env.MAIL_FROM = 'Worker Pay Book <owner@gmail.com>';
});

after(() => server.close());

const mail = () => require('../services/mailService');

test('Brevo takes priority and is used when its key is set', () => {
  process.env.SMTP_HOST = 'smtp.example.com';
  process.env.SMTP_USER = 'x';
  process.env.SMTP_PASS = 'y';
  assert.equal(mail().getMode(), 'brevo');
  delete process.env.SMTP_HOST;
});

test('sends the right request to Brevo', async () => {
  received = [];
  await mail().sendMail({ to: 'raju@example.com', subject: '123456 is your code', text: 'Code 123456', html: '<b>123456</b>' });
  const [req] = received;
  assert.equal(req.method, 'POST');
  assert.equal(req.url, '/v3/smtp/email');
  assert.equal(req.key, 'good-key');
  assert.deepEqual(req.body.sender, { name: 'Worker Pay Book', email: 'owner@gmail.com' });
  assert.deepEqual(req.body.to, [{ email: 'raju@example.com' }]);
  assert.equal(req.body.subject, '123456 is your code');
  assert.equal(req.body.textContent, 'Code 123456');
});

test('a Brevo error becomes a clear 502 EMAIL_FAILED', async () => {
  respondWith = 400;
  const original = console.error;
  console.error = () => {};
  try {
    await assert.rejects(mail().sendMail({ to: 'a@b.co', subject: 's', text: 't' }), (err) => err.statusCode === 502 && err.code === 'EMAIL_FAILED');
  } finally {
    console.error = original;
    respondWith = 201;
  }
});

test('key check: good key passes, bad key fails', async () => {
  assert.equal(await mail().verifyConnection(), true);
  process.env.BREVO_API_KEY = 'bad-key';
  await assert.rejects(mail().verifyConnection(), /rejected the API key/);
  process.env.BREVO_API_KEY = 'good-key';
});

test('MAIL_FROM parsing', () => {
  const { parseFrom } = mail();
  assert.deepEqual(parseFrom('Worker Pay Book <a@b.co>'), { name: 'Worker Pay Book', email: 'a@b.co' });
  assert.deepEqual(parseFrom('a@b.co'), { email: 'a@b.co' });
});
