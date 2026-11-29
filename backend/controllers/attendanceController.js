const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { parseDateOnly } = require('../utils/dates');
const { validateAttendance } = require('../utils/validators');
const attendanceService = require('../services/attendanceService');

exports.getDay = asyncHandler(async (req, res) => {
  const date = parseDateOnly(req.query.date);
  if (!date) throw ApiError.badRequest('Choose a valid date.', { date: 'Enter a valid date.' });
  sendSuccess(res, { data: await attendanceService.getDay(req.user._id, date) });
});

exports.saveDay = asyncHandler(async (req, res) => {
  const { value, errors } = validateAttendance(req.body);
  if (errors) throw ApiError.badRequest(errors.items || errors.date || 'Please correct the highlighted rows.', errors);
  const summary = await attendanceService.saveDay(req.user._id, value);
  sendSuccess(res, { status: 201, data: summary, message: 'Attendance saved.' });
});
