const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { validateDateRange, validatePayment } = require('../utils/validators');
const salaryService = require('../services/salaryService');

function readRange(body) {
  const { value, errors } = validateDateRange(body);
  if (errors) throw ApiError.badRequest('Please choose a valid date range.', errors);
  return value;
}

/** Calculates without saving. */
exports.calculate = asyncHandler(async (req, res) => {
  const { start, end } = readRange(req.body);
  sendSuccess(res, { data: await salaryService.calculateForWorker(req.user._id, req.params.workerId, start, end) });
});

/** Recalculates on the server and saves a snapshot. */
exports.saveCalculation = asyncHandler(async (req, res) => {
  const { start, end } = readRange(req.body);
  const saved = await salaryService.saveCalculation(req.user._id, req.params.workerId, start, end);
  sendSuccess(res, { status: 201, data: saved, message: 'Calculation saved.' });
});

exports.listCalculations = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await salaryService.listCalculations(req.user._id, req.params.workerId) });
});

exports.getCalculation = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await salaryService.getCalculation(req.user._id, req.params.calculationId) });
});

exports.markPaid = asyncHandler(async (req, res) => {
  const { value, errors } = validatePayment(req.body);
  if (errors) throw ApiError.badRequest('Please correct the highlighted fields.', errors);
  const calc = await salaryService.markPaid(req.user._id, req.params.calculationId, value);
  sendSuccess(res, { data: calc, message: 'Payment recorded.' });
});

exports.undoPayment = asyncHandler(async (req, res) => {
  const calc = await salaryService.undoPayment(req.user._id, req.params.calculationId);
  sendSuccess(res, { data: calc, message: 'Payment removed.' });
});

exports.deleteCalculation = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await salaryService.deleteCalculation(req.user._id, req.params.calculationId), message: 'Calculation deleted.' });
});
