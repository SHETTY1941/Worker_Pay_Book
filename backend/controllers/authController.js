const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { validateCredentials, validateSignup, validateProfile } = require('../utils/validators');
const authService = require('../services/authService');
const recovery = require('../services/recoveryService');

const lang = (req) => (req.body && req.body.lang === 'te' ? 'te' : 'en');

exports.status = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authService.getStatus() });
});

/** First run only: create the platform admin. */
exports.setup = asyncHandler(async (req, res) => {
  const { value, errors } = validateCredentials(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const result = await authService.setupAdmin({ ...value, name: req.body.name }, req.body.setupCode, req.get('user-agent'));
  sendSuccess(res, { status: 201, data: result, message: 'Admin account created.' });
});

exports.signup = asyncHandler(async (req, res) => {
  const { value, errors } = validateSignup(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const result = await authService.signup(value, req.get('user-agent'));
  sendSuccess(res, { status: 201, data: result, message: result.status === 'PENDING' ? 'Sign-up sent for approval.' : 'Account created.' });
});

exports.login = asyncHandler(async (req, res) => {
  const { identifier, username, secret } = req.body || {};
  const id = identifier || username;
  if (!id || !secret) throw ApiError.badRequest('Enter your phone, email or username and your PIN or password.');
  sendSuccess(res, { data: await authService.login({ identifier: id, secret }, req.get('user-agent')) });
});

exports.me = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: authService.publicUser(req.user) });
});

exports.logout = asyncHandler(async (req, res) => {
  await authService.logout(req.session._id);
  sendSuccess(res, { message: 'Signed out.' });
});

exports.logoutOthers = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authService.logoutOthers(req.user._id, req.session._id), message: 'Other devices signed out.' });
});

exports.changeCredentials = asyncHandler(async (req, res) => {
  const { value, errors } = validateCredentials(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const user = await authService.changeCredentials(req.user._id, req.body.currentSecret, value, req.session._id);
  sendSuccess(res, { data: user, message: 'Login details changed.' });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { value, errors } = validateProfile(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  sendSuccess(res, { data: await authService.updateProfile(req.user._id, value), message: 'Profile saved.' });
});

exports.forgot = asyncHandler(async (req, res) => {
  const result = await recovery.requestReset({ email: req.body?.email, lang: lang(req) });
  sendSuccess(res, { data: result, message: 'If that is a recovery email, a code has been sent.' });
});

exports.reset = asyncHandler(async (req, res) => {
  const { value, errors } = validateCredentials({ ...req.body, username: 'placeholder' });
  delete (errors || {}).username;
  if (errors && Object.keys(errors).length) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const result = await recovery.resetWithCode(
    { email: req.body.email, code: req.body.code, credentialType: value.credentialType, secret: value.secret },
    req.get('user-agent')
  );
  sendSuccess(res, { data: result, message: 'Login reset.' });
});

exports.startEmailChange = asyncHandler(async (req, res) => {
  const result = await recovery.startEmailChange(req.user._id, { email: req.body?.email, currentSecret: req.body?.currentSecret, lang: lang(req) });
  sendSuccess(res, { data: result, message: 'Code sent.' });
});

exports.confirmEmailChange = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await recovery.confirmEmailChange(req.user._id, req.body?.code), message: 'Recovery email saved.' });
});

exports.removeEmail = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await recovery.removeEmail(req.user._id, req.body?.currentSecret), message: 'Recovery email removed.' });
});

const google = require('../services/googleService');

exports.googleNonce = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: { nonce: await google.issueNonce() } });
});

exports.googleSignIn = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authService.googleSignIn(req.body?.credential, req.get('user-agent')) });
});

exports.googleSignup = asyncHandler(async (req, res) => {
  // The email comes from Google, so any email in the form is ignored.
  const { value, errors } = validateSignup({ ...req.body, email: undefined });
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const result = await authService.googleSignup(req.body.signupTicket, value, req.get('user-agent'));
  sendSuccess(res, { status: 201, data: result, message: result.status === 'PENDING' ? 'Sign-up sent for approval.' : 'Account created.' });
});

exports.googleLink = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authService.linkGoogle(req.user._id, req.body?.credential), message: 'Google connected.' });
});

exports.googleUnlink = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authService.unlinkGoogle(req.user._id, req.body?.currentSecret), message: 'Google disconnected.' });
});

const accountService = require('../services/accountService');

exports.deleteAccount = asyncHandler(async (req, res) => {
  const result = await accountService.deleteOwnAccount(req.user._id, req.body || {});
  sendSuccess(res, { data: result, message: 'Account deleted.' });
});
