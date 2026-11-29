const nodemailer = require('nodemailer');

// Two ways to send email:
//  1. Brevo's HTTPS API: BREVO_API_KEY + MAIL_FROM (a sender verified in Brevo).
//     Works on hosts that block SMTP ports, such as Render's free plan.
//  2. Any SMTP server (Gmail app password, Zoho, Outlook...):
//     SMTP_HOST, SMTP_PORT (587 or 465), SMTP_USER, SMTP_PASS, MAIL_FROM (optional)
// With neither, outside production, emails are printed to the server console so the
// flow can be tried locally. In tests they are kept in `outbox`.

const outbox = [];
let transporter = null;
let mode = null;

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

const brevoConfigured = () => Boolean(process.env.BREVO_API_KEY);
const brevoUrl = () => (process.env.BREVO_API_URL || 'https://api.brevo.com').replace(/\/$/, '');

/** "Name <email>" or "email" -> { name, email } */
function parseFrom(from) {
  const match = String(from || '').match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].replace(/^"|"$/g, '') || undefined, email: match[2].trim() };
  return { email: String(from || '').trim() };
}

function emailFailed(detail) {
  console.error('Email sending failed:', detail);
  const err = new Error('The email could not be sent. Check the email settings on the server.');
  err.statusCode = 502;
  err.code = 'EMAIL_FAILED';
  return err;
}

async function brevoRequest(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    return await fetch(`${brevoUrl()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { 'api-key': process.env.BREVO_API_KEY, accept: 'application/json', 'content-type': 'application/json', ...(options.headers || {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function sendWithBrevo({ from, to, subject, text, html }) {
  const sender = parseFrom(from);
  let res;
  try {
    res = await brevoRequest('/v3/smtp/email', {
      method: 'POST',
      body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, htmlContent: html || undefined }),
    });
  } catch (err) {
    throw emailFailed(`Brevo request failed: ${err.message}`);
  }
  if (!res.ok) throw emailFailed(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json().catch(() => ({}));
}

/** 'brevo' | 'smtp' | 'console' | 'test' | 'off' */
function getMode() {
  if (process.env.NODE_ENV === 'test') return 'test';
  if (brevoConfigured()) return 'brevo';
  if (smtpConfigured()) return 'smtp';
  return process.env.NODE_ENV === 'production' ? 'off' : 'console';
}

function getTransporter() {
  const current = getMode();
  if (transporter && mode === current) return transporter;
  mode = current;
  if (current === 'smtp') {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

const isEnabled = () => getMode() !== 'off';

async function sendMail({ to, subject, text, html }) {
  const current = getMode();
  if (current === 'off') {
    const err = new Error('Email is not set up on the server.');
    err.statusCode = 503;
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'Worker Pay Book <no-reply@localhost>';
  if (current === 'brevo') return sendWithBrevo({ from, to, subject, text, html });
  const info = await getTransporter().sendMail({ from, to, subject, text, html });
  if (current === 'test') outbox.push({ to, subject, text });
  if (current === 'console') {
    console.log(`\n[email: not sent, no SMTP settings] To: ${to}\nSubject: ${subject}\n${text}\n`);
  }
  return info;
}

/** Checks the login without sending anything (used by npm run email:check). */
async function verifyConnection() {
  const current = getMode();
  if (current === 'brevo') {
    const res = await brevoRequest('/v3/account');
    if (!res.ok) throw new Error(`Brevo rejected the API key (HTTP ${res.status}). Create a new key under SMTP & API > API Keys.`);
    return true;
  }
  if (current !== 'smtp') return false;
  await getTransporter().verify();
  return true;
}

module.exports = { sendMail, isEnabled, getMode, verifyConnection, parseFrom, outbox };
