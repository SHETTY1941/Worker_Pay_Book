const ApiError = require('../utils/ApiError');
const { authenticate } = require('../services/authService');

/** Every protected route needs "Authorization: Bearer <token>" for an ACTIVE account. */
const requireAuth = async (req, res, next) => {
  try {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const auth = await authenticate(token);
    if (!auth) return next(new ApiError(401, 'Please sign in.', undefined, 'AUTH_REQUIRED'));
    req.user = auth.user;
    req.session = auth.session;
    return next();
  } catch (err) {
    return next(err);
  }
};

/** Limits a route to one role, e.g. requireRole('CONTRACTOR'). */
const requireRole = (role) => (req, res, next) => {
  if (!req.user || req.user.role !== role) {
    return next(new ApiError(403, role === 'ADMIN' ? 'Only the admin can do this.' : 'This is only for contractor accounts.', undefined, 'FORBIDDEN'));
  }
  return next();
};

module.exports = requireAuth;
module.exports.requireAuth = requireAuth;
module.exports.requireRole = requireRole;
