const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { validateSignup, validateCredentials } = require('../utils/validators');
const adminService = require('../services/adminService');
const authService = require('../services/authService');

exports.listContractors = asyncHandler(async (req, res) => {
  const { contractors, counts } = await adminService.listContractors({ status: req.query.status });
  sendSuccess(res, { data: contractors, meta: { counts } });
});

exports.createContractor = asyncHandler(async (req, res) => {
  const { value, errors } = validateSignup(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  sendSuccess(res, { status: 201, data: await adminService.createContractor(value), message: 'Contractor account created.' });
});

exports.changeStatus = asyncHandler(async (req, res) => {
  const user = await adminService.changeStatus(req.params.id, req.params.action);
  sendSuccess(res, { data: user, message: `Account ${user.status.toLowerCase()}.` });
});

exports.resetSecret = asyncHandler(async (req, res) => {
  const { value, errors } = validateCredentials({ ...req.body, username: 'placeholder' });
  delete (errors || {}).username;
  if (errors && Object.keys(errors).length) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  sendSuccess(res, { data: await adminService.resetContractorSecret(req.params.id, value), message: 'New PIN/password set.' });
});

exports.deleteContractor = asyncHandler(async (req, res) => {
  const result = await adminService.deleteContractor(req.user._id, req.params.id, req.body || {});
  sendSuccess(res, { data: result, message: 'Account deleted.' });
});

exports.getSettings = asyncHandler(async (req, res) => {
  const [settings, unassigned] = await Promise.all([authService.getSettings(), adminService.countUnassigned()]);
  sendSuccess(res, { data: { ...settings, unassigned } });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await adminService.setSignupMode(req.body?.signupMode), message: 'Settings saved.' });
});

exports.assignOldData = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await adminService.assignOldData(req.body?.contractorId), message: 'Old records assigned.' });
});
