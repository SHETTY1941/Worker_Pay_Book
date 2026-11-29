const ApiError = require('./ApiError');

const MESSAGES = {
  username: 'This username is already taken.',
  phone: 'This phone number already has an account.',
  email: 'This email already has an account.',
  googleSub: 'This Google account is already connected to another account.',
};

/** Turns a MongoDB duplicate-key error on users into a friendly 409 with field errors. */
function rethrowDuplicate(err) {
  if (!err || err.code !== 11000) throw err;
  const field = Object.keys(err.keyPattern || err.keyValue || {})[0];
  const message = MESSAGES[field] || 'That is already used by another account.';
  throw new ApiError(409, message, field ? { [field]: message } : undefined, 'DUPLICATE');
}

module.exports = { rethrowDuplicate };
