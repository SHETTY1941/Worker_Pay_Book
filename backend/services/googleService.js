// "Sign in with Google" using Google Identity Services ID tokens.
//
// Every token is verified here on the server:
//  - signature, against Google's published keys (RS256 only)
//  - audience = GOOGLE_CLIENT_ID (issued for this app, not another site)
//  - issuer = Google, not expired, issued recently
//  - email_verified = true
//  - nonce = a single-use value this server issued in the last 10 minutes (no replay)
// Only GOOGLE_CLIENT_ID is needed; this flow uses no client secret.
const crypto = require('crypto');
const mongoose = require('mongoose');
const { jwtVerify, createRemoteJWKSet } = require('jose');
const AuthTicket = require('../models/AuthTicket');
const ApiError = require('../utils/ApiError');

const NONCE_MINUTES = 10;
const SIGNUP_MINUTES = 15;
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

let jwks = null;
let jwksUrl = null;
function googleKeys() {
  const url = process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
  if (!jwks || jwksUrl !== url) {
    jwks = createRemoteJWKSet(new URL(url), { timeoutDuration: 10000, cooldownDuration: 30000 });
    jwksUrl = url;
  }
  return jwks;
}

const clientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim();
const isEnabled = () => Boolean(clientId());

function assertEnabled() {
  if (!isEnabled()) throw new ApiError(503, 'Sign in with Google is not set up on the server.', undefined, 'GOOGLE_NOT_CONFIGURED');
}

const randomValue = () => crypto.randomBytes(32).toString('base64url');

async function issueNonce() {
  assertEnabled();
  const value = randomValue();
  await AuthTicket.create({ value, purpose: 'GOOGLE_NONCE', expiresAt: new Date(Date.now() + NONCE_MINUTES * 60000) });
  return value;
}

/** Atomically takes a ticket so it can be used only once. */
async function takeTicket(value, purpose) {
  if (typeof value !== 'string' || value.length < 20 || value.length > 200) return null;
  return AuthTicket.findOneAndDelete({ value, purpose, expiresAt: mongoose.trusted({ $gt: new Date() }) }).lean();
}

const invalid = (why) => {
  if (process.env.NODE_ENV !== 'test') console.warn('Rejected Google token:', why);
  return new ApiError(401, 'Google sign-in could not be verified. Please try again.', undefined, 'GOOGLE_INVALID');
};

/** Returns { sub, email, name, picture } for a genuine, fresh, single-use Google ID token. */
async function verifyCredential(credential) {
  assertEnabled();
  if (typeof credential !== 'string' || credential.length > 4096 || credential.split('.').length !== 3) throw invalid('malformed');

  let payload;
  try {
    ({ payload } = await jwtVerify(credential, googleKeys(), {
      issuer: ISSUERS,
      audience: clientId(),
      algorithms: ['RS256'],
      maxTokenAge: '1h',
      clockTolerance: 60,
    }));
  } catch (err) {
    throw invalid(err.code || err.message);
  }

  if (!payload.sub) throw invalid('no sub');
  if (payload.email_verified !== true || !payload.email) {
    throw new ApiError(401, 'Your Google email address is not verified.', undefined, 'GOOGLE_EMAIL_UNVERIFIED');
  }
  if (!(await takeTicket(payload.nonce, 'GOOGLE_NONCE'))) throw invalid('nonce missing, reused or expired');

  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name.slice(0, 100) : '',
  };
}

/** Holds a verified Google identity for 15 minutes while the person fills in the sign-up form. */
async function holdForSignup(identity) {
  const value = randomValue();
  await AuthTicket.create({ value, purpose: 'GOOGLE_SIGNUP', data: identity, expiresAt: new Date(Date.now() + SIGNUP_MINUTES * 60000) });
  return value;
}

const signupExpired = () =>
  new ApiError(400, 'This Google sign-up has expired. Please press "Sign in with Google" again.', undefined, 'GOOGLE_SIGNUP_EXPIRED');

/** Reads the held identity without using it up (so a form mistake can be corrected). */
async function peekSignup(value) {
  if (typeof value !== 'string' || value.length < 20 || value.length > 200) throw signupExpired();
  const ticket = await AuthTicket.findOne({ value, purpose: 'GOOGLE_SIGNUP', expiresAt: mongoose.trusted({ $gt: new Date() }) }).lean();
  if (!ticket) throw signupExpired();
  return ticket.data;
}

/** Uses the held identity up once the account exists. */
async function finishSignup(value) {
  await AuthTicket.deleteOne({ value, purpose: 'GOOGLE_SIGNUP' });
}

module.exports = { isEnabled, clientId, issueNonce, verifyCredential, holdForSignup, peekSignup, finishSignup };
