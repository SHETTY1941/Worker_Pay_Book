const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { validateNewEntry } = require('../utils/validators');
const entryService = require('../services/entryService');

exports.listEntries = asyncHandler(async (req, res) => {
  const { items, meta } = await entryService.listEntries(req.user._id, req.params.workerId, req.query);
  sendSuccess(res, { data: items, meta });
});

exports.createEntries = asyncHandler(async (req, res) => {
  const { value, errors } = validateNewEntry(req.body);
  if (errors) throw ApiError.badRequest(errors.entry || 'Please correct the highlighted fields.', errors);
  const created = await entryService.createEntries(req.user._id, req.params.workerId, value);
  sendSuccess(res, { status: 201, data: created, message: created.length > 1 ? `${created.length} records saved.` : 'Entry saved.' });
});

exports.updateEntry = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await entryService.updateEntry(req.user._id, req.params.entryId, req.body), message: 'Entry updated.' });
});

exports.deleteEntry = asyncHandler(async (req, res) => {
  const entry = await entryService.deleteEntry(req.user._id, req.params.entryId);
  sendSuccess(res, { data: { _id: entry._id }, message: 'Entry deleted.' });
});
