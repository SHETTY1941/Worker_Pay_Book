const mongoose = require('mongoose');
const User = require('../models/User');
const Session = require('../models/Session');
const Setting = require('../models/Setting');
const ApiError = require('../utils/ApiError');
const { hashSecret, verifySecret, newToken, hashToken, safeEqual } = require('../utils/auth');
const { parseIdentifier } = require('../utils/validators');
const { rethrowDuplicate } = require('../utils/duplicates');
const { getMode } = require('./mailService');
const notify = require('./notifyService');
const google = require('./googleService');

const SESSION_DAYS = 90;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const DAY_MS = 24 * 60 * 60 * 1000;
// Compared against when no user matches, so a wrong username takes as long as a wrong PIN.
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(86) + '==';

const sessionExpiry = () => new Date(Date.now() + SESSION_DAYS * DAY_MS);

async function createSession(userId, userAgent) {
  const token = newToken();
  await Session.create({ tokenHash: hashToken(token), userId, userAgent: String(userAgent || '').slice(0, 300), expiresAt: sessionExpiry() });
  return token;
}

function publicUser(user) {
  return {
    id: String(user._id),
    role: user.role,
    status: user.status,
    name: user.name || '',
    username: user.username,
    phone: user.phone || '',
    email: user.email || '',
    emailVerified: Boolean(user.emailVerified),
    credentialType: user.credentialType,
    googleLinked: Boolean(user.googleSub),
    googleEmail: user.googleEmail || '',
  };
}

async function getSettings() {
  const doc = await Setting.findOne({ key: 'platform' }).lean();
  return { signupMode: doc?.signupMode || 'APPROVAL' };
}

async function getStatus() {
  const mode = getMode();
  const { signupMode } = await getSettings();
  return {
    setupRequired: !(await User.exists({ role: 'ADMIN' })),
    signupMode,
    emailRecovery: mode !== 'off',
    emailPreview: mode === 'console',
    googleClientId: google.clientId() || null,
  };
}

/**
 * First run: create the platform admin (you).
 * If SETUP_CODE is set it must be supplied; in production it is required.
 */
async function setupAdmin({ username, credentialType, secret, name }, setupCode, userAgent) {
  if (await User.exists({ role: 'ADMIN' })) throw new ApiError(409, 'The admin account already exists. Sign in instead.', undefined, 'ALREADY_SET_UP');

  const required = process.env.SETUP_CODE;
  if (required) {
    if (!setupCode || !safeEqual(setupCode, required)) {
      throw ApiError.badRequest('The setup code is wrong.', { setupCode: 'Enter the SETUP_CODE from the server settings.' });
    }
  } else if (process.env.NODE_ENV === 'production') {
    throw new ApiError(403, 'Set SETUP_CODE in the server environment before creating the admin account.', undefined, 'SETUP_CODE_REQUIRED');
  }

  let user;
  try {
    user = await User.create({ role: 'ADMIN', status: 'ACTIVE', name: name || 'Admin', username, credentialType, secretHash: await hashSecret(secret) });
  } catch (err) {
    rethrowDuplicate(err);
  }
  const token = await createSession(user._id, userAgent);
  return { token, user: publicUser(user) };
}

/** Contractor sign-up. Depending on the admin's setting it is refused, waits for approval, or starts now. */
async function signup(value, userAgent) {
  const { signupMode } = await getSettings();
  if (signupMode === 'ADMIN_ONLY') throw new ApiError(403, 'New accounts are created by the admin. Please contact them.', undefined, 'SIGNUP_CLOSED');

  const status = signupMode === 'OPEN' ? 'ACTIVE' : 'PENDING';
  let user;
  try {
    user = await User.create({
      role: 'CONTRACTOR',
      status,
      name: value.name,
      username: value.username,
      phone: value.phone,
      email: value.email || undefined,
      emailVerified: false,
      credentialType: value.credentialType,
      secretHash: await hashSecret(value.secret),
      reviewedAt: status === 'ACTIVE' ? new Date() : null,
    });
  } catch (err) {
    rethrowDuplicate(err);
  }

  if (status === 'PENDING') {
    notify.newSignup(user).catch(() => {});
    return { status, user: publicUser(user) };
  }
  const token = await createSession(user._id, userAgent);
  return { status, token, user: publicUser(user) };
}

function assertCanSignIn(user) {
  if (user.status === 'PENDING') throw new ApiError(403, 'Your account is waiting for approval by the admin.', undefined, 'ACCOUNT_PENDING');
  if (user.status === 'REJECTED') throw new ApiError(403, 'Your sign-up was not approved. Please contact the admin.', undefined, 'ACCOUNT_REJECTED');
  if (user.status === 'SUSPENDED') throw new ApiError(403, 'Your account is suspended. Please contact the admin.', undefined, 'ACCOUNT_SUSPENDED');
}

async function findByIdentifier(identifier) {
  const parsed = parseIdentifier(identifier);
  if (!parsed) return null;
  return User.findOne({ [parsed.field]: parsed.value });
}

async function login({ identifier, secret }, userAgent) {
  const user = await findByIdentifier(identifier);
  if (!user) {
    await verifySecret(String(secret || ''), DUMMY_HASH);
    throw new ApiError(401, 'Wrong phone, email, username, PIN or password.', undefined, 'BAD_CREDENTIALS');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    throw new ApiError(429, `Too many wrong attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`, undefined, 'LOCKED');
  }

  if (!(await verifySecret(String(secret || ''), user.secretHash))) {
    user.failedAttempts += 1;
    if (user.failedAttempts >= MAX_FAILED) {
      user.failedAttempts = 0;
      user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
    }
    await user.save();
    throw new ApiError(401, 'Wrong phone, email, username, PIN or password.', undefined, 'BAD_CREDENTIALS');
  }

  // Only someone who knows the PIN learns the account's status.
  assertCanSignIn(user);

  user.failedAttempts = 0;
  user.lockedUntil = null;
  user.lastLoginAt = new Date();
  await user.save();
  const token = await createSession(user._id, userAgent);
  return { token, user: publicUser(user) };
}

/**
 * Sign in with a Google ID token. Signs in the account linked to this Google identity;
 * otherwise starts a Google sign-up (it never attaches Google to an existing account by email).
 */
async function googleSignIn(credential, userAgent) {
  const identity = await google.verifyCredential(credential);
  const user = await User.findOne({ googleSub: identity.sub });
  if (user) {
    assertCanSignIn(user);
    user.lastLoginAt = new Date();
    await user.save();
    const token = await createSession(user._id, userAgent);
    return { token, user: publicUser(user) };
  }

  if (await User.exists({ email: identity.email })) {
    throw new ApiError(
      409,
      'An account with this email already exists. Sign in with your phone and PIN, then connect Google in Settings.',
      undefined,
      'GOOGLE_NOT_LINKED'
    );
  }
  const { signupMode } = await getSettings();
  if (signupMode === 'ADMIN_ONLY') throw new ApiError(403, 'New accounts are created by the admin. Please contact them.', undefined, 'SIGNUP_CLOSED');

  const signupTicket = await google.holdForSignup(identity);
  return { needsSignup: true, signupTicket, profile: { name: identity.name, email: identity.email } };
}

/** Finish a Google sign-up: the email comes verified from Google; phone, username and a backup PIN from the form. */
async function googleSignup(signupTicket, value, userAgent) {
  const identity = await google.peekSignup(signupTicket);
  const { signupMode } = await getSettings();
  if (signupMode === 'ADMIN_ONLY') throw new ApiError(403, 'New accounts are created by the admin. Please contact them.', undefined, 'SIGNUP_CLOSED');

  const status = signupMode === 'OPEN' ? 'ACTIVE' : 'PENDING';
  let user;
  try {
    user = await User.create({
      role: 'CONTRACTOR',
      status,
      name: value.name,
      username: value.username,
      phone: value.phone,
      email: identity.email,
      emailVerified: true,
      googleSub: identity.sub,
      googleEmail: identity.email,
      googleLinkedAt: new Date(),
      credentialType: value.credentialType,
      secretHash: await hashSecret(value.secret),
      reviewedAt: status === 'ACTIVE' ? new Date() : null,
    });
  } catch (err) {
    rethrowDuplicate(err);
  }
  await google.finishSignup(signupTicket);

  if (status === 'PENDING') {
    notify.newSignup(user).catch(() => {});
    return { status, user: publicUser(user) };
  }
  const token = await createSession(user._id, userAgent);
  return { status, token, user: publicUser(user) };
}

/** Signed in: connect a Google account so it can be used to sign in from now on. */
async function linkGoogle(userId, credential) {
  const identity = await google.verifyCredential(credential);
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  const owner = await User.findOne({ googleSub: identity.sub }).lean();
  if (owner && String(owner._id) !== String(user._id)) {
    throw new ApiError(409, 'This Google account is already connected to another account.', undefined, 'GOOGLE_IN_USE');
  }
  user.googleSub = identity.sub;
  user.googleEmail = identity.email;
  user.googleLinkedAt = new Date();
  // Google has verified this address; use it for PIN resets if none is confirmed yet.
  if (!user.emailVerified && !(await User.exists({ email: identity.email, _id: mongoose.trusted({ $ne: user._id }) }))) {
    user.email = identity.email;
    user.emailVerified = true;
  }
  await user.save();
  return publicUser(user);
}

/** Disconnect Google. Needs the PIN/password, which stays as the way to sign in. */
async function unlinkGoogle(userId, currentSecret) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  if (!(await verifySecret(String(currentSecret || ''), user.secretHash))) {
    throw ApiError.badRequest('The current password or PIN is wrong.', { currentSecret: 'This is not your current password or PIN.' });
  }
  user.googleSub = undefined;
  user.googleEmail = undefined;
  user.googleLinkedAt = null;
  await user.save();
  return publicUser(user);
}

/** { user, session } for a valid token of an ACTIVE account, else null. Extends the session while used. */
async function authenticate(token) {
  if (!token) return null;
  const session = await Session.findOne({ tokenHash: hashToken(token), expiresAt: mongoose.trusted({ $gt: new Date() }) });
  if (!session || !session.userId) return null;
  const user = await User.findById(session.userId).lean();
  if (!user || user.status !== 'ACTIVE') return null;
  if (Date.now() - session.lastUsedAt.getTime() > DAY_MS) {
    session.lastUsedAt = new Date();
    session.expiresAt = sessionExpiry();
    await session.save();
  }
  return { user, session };
}

async function logout(sessionId) {
  await Session.deleteOne({ _id: sessionId });
}

async function logoutOthers(userId, keepSessionId) {
  const { deletedCount } = await Session.deleteMany({ userId, _id: mongoose.trusted({ $ne: keepSessionId }) });
  return { signedOut: deletedCount };
}

/** Change username / PIN / password. Requires the current secret; signs out other devices. */
async function changeCredentials(userId, currentSecret, next, keepSessionId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  if (!(await verifySecret(String(currentSecret || ''), user.secretHash))) {
    throw ApiError.badRequest('The current password or PIN is wrong.', { currentSecret: 'This is not your current password or PIN.' });
  }
  user.username = next.username;
  user.credentialType = next.credentialType;
  user.secretHash = await hashSecret(next.secret);
  try {
    await user.save();
  } catch (err) {
    rethrowDuplicate(err);
  }
  await logoutOthers(user._id, keepSessionId);
  return publicUser(user);
}

async function updateProfile(userId, value) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'Please sign in again.', undefined, 'AUTH_REQUIRED');
  user.set(value);
  try {
    await user.save();
  } catch (err) {
    rethrowDuplicate(err);
  }
  return publicUser(user);
}

/** Used by `npm run reset-login`: set a new PIN/password for the account found by phone, email or username. */
async function resetCredentials(identifier, { credentialType, secret }) {
  const user = await findByIdentifier(identifier);
  if (!user) throw new Error(`No account found for "${identifier}".`);
  user.credentialType = credentialType;
  user.secretHash = await hashSecret(secret);
  user.failedAttempts = 0;
  user.lockedUntil = null;
  await user.save();
  await Session.deleteMany({ userId: user._id });
  return publicUser(user);
}

module.exports = {
  getStatus,
  getSettings,
  setupAdmin,
  signup,
  login,
  authenticate,
  logout,
  logoutOthers,
  changeCredentials,
  updateProfile,
  resetCredentials,
  publicUser,
  createSession,
  googleSignIn,
  googleSignup,
  linkGoogle,
  unlinkGoogle,
};
