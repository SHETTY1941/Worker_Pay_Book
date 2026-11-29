const asyncHandler = require('../utils/asyncHandler');
const { exportAll } = require('../services/exportService');

exports.exportExcel = asyncHandler(async (req, res) => {
  const buffer = await exportAll(req.user._id);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="worker-pay-book-${stamp}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buffer);
});
