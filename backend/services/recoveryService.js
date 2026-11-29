const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Session = require('../models/Session');
const ApiError = require('../utils/ApiError');
const { hashSecret, verifySecret } = require('../utils/auth');
const { rethrowDuplicate } = require('../utils/duplicates');
const { sendMail } = require('./mailService');

const CODE_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const MAX_SENDS_PER_HOUR = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => e.length <= 254 && EMAIL_RE.test(e);

const hashCode = (code, salt) => crypto.createHmac('sha256', salt).update(String(code)).digest('hex');

function safeEqualHex(a, b) {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** "r***u@gmail.com" */
function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  if (!domain) return '';
  const shown = user.length <= 2 ? user[0] : `${user[0]}${'*'.repeat(Math.min(user.length - 2, 5))}${user[user.length - 1]}`;
  return `${shown}@${domain}`;
}

/** How long until another code may be sent (seconds), or 0. */
function waitSeconds(admin, now = Date.now()) {
  const sends = admin.codeSends || {};
  if (sends.lastSentAt && now - sends.lastSentAt.getTime() < RESEND_SECONDS * 1000) {
    return Math.ceil((RESEND_SECONDS * 1000 - (now - sends.lastSentAt.getTime())) / 1000);
  }
  if (sends.windowStart && now - sends.windowStart.getTime() < 3600 * 1000 && sends.count >= MAX_SENDS_PER_HOUR) {
    return Math.ceil((3600 * 1000 - (now - sends.windowStart.getTime())) / 1000);
  }
  return 0;
}

/** Creates a new 6-digit code on the admin document (replacing any older one). */
function issueCode(admin, purpose, pendingEmail = '') {
  const now = new Date();
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const salt = crypto.randomBytes(16).toString('hex');
  admin.emailCode = { purpose, codeHash: hashCode(code, salt), salt, expiresAt: new Date(now.getTime() + CODE_MINUTES * 60000), attempts: 0, pendingEmail };
  const sends = admin.codeSends || {};
  const inWindow = sends.windowStart && now - sends.windowStart < 3600 * 1000;
  admin.codeSends = { windowStart: inWindow ? sends.windowStart : now, count: inWindow ? (sends.count || 0) + 1 : 1, lastSentAt: now };
  return code;
}

/** Checks a code. Wrong guesses are counted; after 5 the code stops working. */
async function consumeCode(admin, purpose, code) {
  const stored = admin.emailCode;
  const fail = (message) => ApiError.badRequest(message, { code: message });
  if (!stored || stored.purpose !== purpose) throw fail('No code was requested, or it was replaced. Request a new code.');
  if (stored.expiresAt < new Date()) throw fail('This code has expired. Request a new code.');
  if (stored.attempts >= MAX_CODE_ATTEMPTS) throw fail('Too many wrong codes. Request a new code.');

  const ok = /^\d{6}$/.test(String(code || '').trim()) && safeEqualHex(hashCode(String(code).trim(), stored.salt), stored.codeHash);
  if (!ok) {
    admin.emailCode.attempts += 1;
    await admin.save();
    const left = MAX_CODE_ATTEMPTS - admin.emailCode.attempts;
    throw fail(left > 0 ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Request a new code.');
  }
  const pendingEmail = stored.pendingEmail;
  admin.emailCode = null;
  return { pendingEmail };
}

const TEXT = {
  en: {
    resetSubject: (c) => `${c} is your code to reset your login`,
    resetBody: (c, u) =>
      `Your code to reset the PIN or password for the Worker Pay Book app is:\n\n${c}\n\nYour username is: ${u}\n\nThe code works for ${CODE_MINUTES} minutes. If you did not ask for this, ignore this email; your login has not changed.`,
    verifySubject: (c) => `${c} is your code to confirm this email`,
    verifyBody: (c) =>
      `Enter this code in the Worker Pay Book app to use this email for resetting your login:\n\n${c}\n\nThe code works for ${CODE_MINUTES} minutes. If you did not ask for this, ignore this email.`,
  },
  te: {
    resetSubject: (c) => `లాగిన్ రీసెట్ కోడ్: ${c}`,
    resetBody: (c, u) =>
      `పనివారి చెల్లింపుల పుస్తకం యాప్‌లో మీ PIN లేదా పాస్‌వర్డ్ రీసెట్ చేయడానికి కోడ్:\n\n${c}\n\nమీ యూజర్ పేరు: ${u}\n\nఈ కోడ్ ${CODE_MINUTES} నిమిషాలు పనిచేస్తుంది. మీరు అడగకపోతే ఈ ఈమెయిల్‌ను పట్టించుకోకండి; మీ లాగిన్ మారలేదు.`,
    verifySubject: (c) => `ఈమెయిల్ నిర్ధారణ కోడ్: ${c}`,
    verifyBody: (c) =>
      `లాగిన్ రీసెట్ కోసం ఈ ఈమెయిల్ ఉపయోగించడానికి, పనివారి చెల్లింపుల పుస్తకం యాప్‌లో ఈ కోడ్ నమోదు చేయండి:\n\n${c}\n\nఈ కోడ్ ${CODE_MINUTES} నిమిషాలు పనిచేస్తుంది. మీరు అడగకపోతే ఈ ఈమెయిల్‌ను పట్టించుకోకండి.`,
  },
};
const textFor = (lang) => (lang === 'te' ? TEXT.te : TEXT.en);

function codeHtml(body, code) {
  const escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<div style="font-family:Arial,'Noto Sans Telugu',sans-serif;font-size:15px;line-height:1.6;color:#1e293b">${escaped
    .replace(code, `<span style="display:inline-block;font-size:28px;font-weight:700;letter-spacing:6px;padding:8px 14px;background:#eff4ff;border-radius:8px;color:#1d4ed8">${code}</span>`)
    .replace(/\n/g, '<br>')}</div>`;
}

/**
 * Step 1 of "forgot". Always answers the same way, whether or not the email matches,
 * so the form cannot be used to discover the recovery address.
 */
async function requestReset({ email, lang }) {
  const target = normalizeEmail(email);
  if (!validEmail(target)) throw ApiError.badRequest('Enter a valid email address.', { email: 'Enter a valid email address.' });
  const admin = await User.findOne({ email: target, emailVerified: true, status: 'ACTIVE' });
  if (admin && waitSeconds(admin) === 0) {
    const code = issueCode(admin, 'RESET');
    await admin.save();
    const t = textFor(lang);
    const body = t.resetBody(code, admin.username);
    await sendMail({ to: target, subject: t.resetSubject(code), text: body, html: codeHtml(body, code) });
  }
  return { sent: true, resendAfter: RESEND_SECONDS };
}

/** Step 2 of "forgot": code + new PIN/password. Signs out every device and signs this one in. */
async function resetWithCode({ email, code, credentialType, secret }, userAgent) {
  const admin = await User.findOne({ email: normalizeEmail(email), emailVerified: true, status: 'ACTIVE' });
  const generic = () => ApiError.badRequest('That code is not valid. Request a new code.', { code: 'That code is not valid. Request a new code.' });
  if (!admin) throw generic();

  await consumeCode(admin, 'RESET', code);
  admin.credentialType = credentialType;
  admin.secretHash = await hashSecret(secret);
  admin.failedAttempts = 0;
  admin.lockedUntil = null;
  await admin.save();

  await Session.deleteMany({ userId: admin._id });
  const { createSession, publicUser } = require('./authService');
  const token = await createSession(admin._id, userAgent);
  return { token, user: publicUser(admin) };
}

async function requireCurrentSecret(admin, currentSecret) {
  if (!(await verifySecret(String(currentSecret || ''), admin.secretHash))) {
    throw ApiError.badRequest('The current PIN or password is wrong.', { currentSecret: 'This is not your current PIN or password.' });
  }
}

/** Signed in: send a code to a new recovery email. Needs the current PIN/password. */
async function startEmailChange(adminId, { email, currentSecret, lang }) {
  const admin = await User.findById(adminId);
  if (!admin) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  await requireCurrentSecret(admin, currentSecret);
  const target = normalizeEmail(email);
  if (!validEmail(target)) throw ApiError.badRequest('Enter a valid email address.', { email: 'Enter a valid email address.' });
  if (await User.exists({ email: target, _id: mongoose.trusted({ $ne: admin._id }) })) {
    throw new ApiError(409, 'This email already has an account.', { email: 'This email already has an account.' }, 'DUPLICATE');
  }
  const wait = waitSeconds(admin);
  if (wait > 0) throw new ApiError(429, `Please wait ${wait} seconds before asking for another code.`, undefined, 'CODE_COOLDOWN');

  const code = issueCode(admin, 'VERIFY_EMAIL', target);
  await admin.save();
  const t = textFor(lang);
  const body = t.verifyBody(code);
  await sendMail({ to: target, subject: t.verifySubject(code), text: body, html: codeHtml(body, code) });
  return { sentTo: target, resendAfter: RESEND_SECONDS };
}

/** Signed in: confirm the code; the email becomes the recovery email. */
async function confirmEmailChange(adminId, code) {
  const admin = await User.findById(adminId);
  if (!admin) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  const { pendingEmail } = await consumeCode(admin, 'VERIFY_EMAIL', code);
  admin.email = pendingEmail;
  admin.emailVerified = true;
  try {
    await admin.save();
  } catch (err) {
    rethrowDuplicate(err);
  }
  return { email: admin.email, emailVerified: true };
}

async function removeEmail(adminId, currentSecret) {
  const admin = await User.findById(adminId);
  if (!admin) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  await requireCurrentSecret(admin, currentSecret);
  admin.email = undefined;
  admin.emailVerified = false;
  admin.emailCode = null;
  await admin.save();
  return { email: '', emailVerified: false };
}

module.exports = { requestReset, resetWithCode, startEmailChange, confirmEmailChange, removeEmail, maskEmail, CODE_MINUTES, RESEND_SECONDS };
