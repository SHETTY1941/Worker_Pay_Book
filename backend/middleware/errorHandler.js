const mongoose = require('mongoose');

// Centralized error handler. Every error response has the shape
// { success: false, message, errors? } where errors maps field -> message.
// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong.';
  let errors = err.errors;

  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Please correct the highlighted fields.';
    errors = Object.fromEntries(Object.entries(err.errors).map(([field, e]) => [field, e.message]));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid value for ${err.path}.`;
    errors = undefined;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'The request is too large.';
  } else if (/^E(AUTH|CONNECTION|SOCKET|DNS|TLS|ENVELOPE|MESSAGE)$/.test(err.code || '') || err.responseCode) {
    // Nodemailer could not hand the email to the SMTP server.
    console.error('Email sending failed:', err.code || '', err.response || err.message);
    status = 502;
    message = 'The email could not be sent. Check the SMTP settings on the server.';
    err.code = 'EMAIL_FAILED';
  } else if (
    ['MongoServerSelectionError', 'MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoNotConnectedError', 'MongoPoolClearedError', 'MongoTopologyClosedError'].includes(err.name) ||
    /buffering timed out|Client must be connected|connection .* closed/i.test(err.message || '')
  ) {
    // The database is briefly unreachable (network blip, Atlas maintenance). Mongoose reconnects by itself.
    status = 503;
    message = 'The database is not reachable right now. Please try again in a moment.';
    err.code = 'DB_UNAVAILABLE';
  }

  if (status >= 500) {
    console.error(err);
    if (process.env.NODE_ENV === 'production' && status === 500) message = 'Something went wrong on the server.';
  }

  const body = { success: false, message };
  if (typeof err.code === 'string' && /^[A-Z_]+$/.test(err.code)) body.code = err.code;
  if (errors && typeof errors === 'object' && Object.keys(errors).length) body.errors = errors;
  if (process.env.NODE_ENV === 'development' && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
};
