const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const workerService = require('../services/workerService');

exports.listWorkers = asyncHandler(async (req, res) => {
  const status = req.query.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  const group = ['WORK', 'HOME'].includes(req.query.group) ? req.query.group : null;
  const { workers, counts } = await workerService.listWorkers(req.user._id, { status, group });
  sendSuccess(res, { data: workers, meta: { status, group, counts } });
});

exports.getWorker = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await workerService.getWorker(req.user._id, req.params.id) });
});

exports.createWorker = asyncHandler(async (req, res) => {
  const worker = await workerService.createWorker(req.user._id, req.body);
  sendSuccess(res, { status: 201, data: worker, message: 'Worker added.' });
});

exports.updateWorker = asyncHandler(async (req, res) => {
  if (!req.body || !Object.keys(req.body).length) throw ApiError.badRequest('Nothing to update.');
  const worker = await workerService.updateWorker(req.user._id, req.params.id, req.body);
  sendSuccess(res, { data: worker, message: 'Worker updated.' });
});

exports.archiveWorker = asyncHandler(async (req, res) => {
  const worker = await workerService.setStatus(req.user._id, req.params.id, 'INACTIVE');
  sendSuccess(res, { data: worker, message: 'Worker moved to inactive.' });
});

exports.restoreWorker = asyncHandler(async (req, res) => {
  const worker = await workerService.setStatus(req.user._id, req.params.id, 'ACTIVE');
  sendSuccess(res, { data: worker, message: 'Worker is active again.' });
});

exports.deleteWorker = asyncHandler(async (req, res) => {
  const summary = await workerService.deleteWorker(req.user._id, req.params.id);
  sendSuccess(res, { data: summary, message: 'Worker and their records deleted.' });
});
