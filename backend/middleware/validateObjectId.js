const ApiError = require('../utils/ApiError');
const { isObjectId } = require('../utils/validators');

/** Rejects malformed ids with 400 before they reach the database. */
const LABELS = { id: 'worker', workerId: 'worker', entryId: 'entry', calculationId: 'calculation' };

module.exports = (...params) => (req, res, next) => {
  for (const param of params) {
    if (!isObjectId(req.params[param])) {
      return next(ApiError.badRequest(`Invalid ${LABELS[param] || param} id.`));
    }
  }
  return next();
};
