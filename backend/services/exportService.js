const Worker = require('../models/Worker');
const WorkEntry = require('../models/WorkEntry');
const SalaryCalculation = require('../models/SalaryCalculation');
const { buildWorkbook } = require('../utils/xlsx');

const TYPE_LABEL = { LEAVE: 'Leave / not delivered', MONEY_TAKEN: 'Money taken', EXTRA_PAY: 'Extra pay', QUANTITY: 'Delivered', TASK: 'Pieces / tasks' };
const PAY_LABEL = { MONTHLY: 'Monthly', DAILY: 'Per day', PER_UNIT: 'Per unit', PER_TASK: 'Per piece' };
const CATEGORY_LABEL = {
  LABOUR: 'Construction labour', MASON: 'Mason', HELPER: 'Helper', CARPENTER: 'Carpenter', OTHER_WORK: 'Other (work)',
  MAID: 'Maid', COOK: 'Cook', DRIVER: 'Driver', MILK: 'Milk', NEWSPAPER: 'Newspaper', WASHING: 'Washing / ironing', WATCHMAN: 'Watchman', OTHER_HOME: 'Other (home)',
};
const categoryOf = (w) => w.categoryLabel || CATEGORY_LABEL[w.category || 'LABOUR'] || w.category;
function rateOf(w) {
  const p = w.payType || 'MONTHLY';
  if (p === 'DAILY') return w.dailyRate;
  if (p === 'PER_UNIT') return w.unitRate;
  if (p === 'PER_TASK') return w.taskRate;
  return w.monthlySalary;
}
function rateUnit(w) {
  const p = w.payType || 'MONTHLY';
  if (p === 'PER_UNIT') return `per ${w.unitName || 'unit'}${w.dailyQuantity ? `, usually ${w.dailyQuantity} a day` : ''}`;
  if (p === 'PER_TASK') return `per ${w.taskName || 'piece'}`;
  return p === 'DAILY' ? 'per day' : 'per month';
}
const STATUS_LABEL = { CONTRACTOR_PAYS: 'Contractor pays worker', WORKER_OWES: 'Worker owes money', SETTLED: 'No amount pending' };
const METHOD_LABEL = { CASH: 'Cash', UPI: 'UPI', BANK: 'Bank transfer' };

/** Everything in one workbook: workers, records, salary calculations and payments. */
async function exportAll(contractorId) {
  const [workers, entries, calcs] = await Promise.all([
    Worker.find({ contractorId }).sort({ name: 1 }).collation({ locale: 'en' }).lean(),
    WorkEntry.find({ contractorId }).sort({ date: 1, createdAt: 1 }).lean(),
    SalaryCalculation.find({ contractorId }).sort({ endDate: 1, calculatedAt: 1 }).lean(),
  ]);
  const nameOf = new Map(workers.map((w) => [String(w._id), w.name]));

  const workerRows = workers.map((w) => ({
    name: w.name,
    group: (w.group || 'WORK') === 'HOME' ? 'Home' : 'Work',
    category: categoryOf(w),
    village: w.village,
    phone: w.phone || '',
    payType: PAY_LABEL[w.payType || 'MONTHLY'],
    rate: rateOf(w),
    rateUnit: rateUnit(w),
    status: w.status === 'INACTIVE' ? 'Inactive' : 'Active',
    added: w.createdAt,
  }));

  const entryRows = entries.map((e) => ({
    worker: nameOf.get(String(e.workerId)) || '(deleted worker)',
    date: e.date,
    type: e.type === 'LEAVE' && e.leaveDuration === 'HALF' ? 'Leave (half day)' : TYPE_LABEL[e.type] || e.type,
    days: e.type === 'LEAVE' ? (e.leaveDuration === 'HALF' ? 0.5 : 1) : null,
    quantity: e.type === 'QUANTITY' || e.type === 'TASK' ? e.quantity : null,
    amount: e.type === 'MONEY_TAKEN' || e.type === 'EXTRA_PAY' ? e.amount : null,
    reason: e.reason || '',
  }));

  const calcRows = calcs.map((c) => ({
    worker: c.workerName,
    start: c.startDate,
    end: c.endDate,
    totalDays: c.totalDays,
    leaveDays: c.leaveDays,
    workingDays: c.workingDays,
    dailyWage: c.dailyWage,
    earned: c.salaryEarned,
    extra: c.totalExtraPay || 0,
    taken: c.totalMoneyTaken,
    previous: c.previousBalance || 0,
    final: c.finalSettlement,
    status: STATUS_LABEL[c.settlementStatus] || c.settlementStatus,
    paidAmount: c.payment ? c.payment.amount : null,
    paidOn: c.payment ? c.payment.paidOn : null,
    method: c.payment ? METHOD_LABEL[c.payment.method] : '',
    remaining: c.payment ? c.payment.remainingBalance : null,
    saved: c.calculatedAt,
  }));

  return buildWorkbook([
    {
      name: 'Workers',
      columns: [
        { header: 'Name', key: 'name', width: 24 },
        { header: 'Group', key: 'group', width: 8 },
        { header: 'Category', key: 'category', width: 18 },
        { header: 'Village / area', key: 'village', width: 18 },
        { header: 'Phone', key: 'phone', width: 14 },
        { header: 'Paid', key: 'payType', width: 10 },
        { header: 'Rate (₹)', key: 'rate', kind: 'money', width: 12 },
        { header: 'Rate is', key: 'rateUnit', width: 26 },
        { header: 'Status', key: 'status', width: 10 },
        { header: 'Added on', key: 'added', kind: 'date', width: 13 },
      ],
      rows: workerRows,
    },
    {
      name: 'Records',
      columns: [
        { header: 'Worker', key: 'worker', width: 24 },
        { header: 'Date', key: 'date', kind: 'date', width: 13 },
        { header: 'Type', key: 'type', width: 16 },
        { header: 'Leave days', key: 'days', kind: 'number', width: 11 },
        { header: 'Quantity', key: 'quantity', kind: 'number', width: 10 },
        { header: 'Amount (₹)', key: 'amount', kind: 'money', width: 13 },
        { header: 'Reason', key: 'reason', width: 30 },
      ],
      rows: entryRows,
    },
    {
      name: 'Salary and payments',
      columns: [
        { header: 'Worker', key: 'worker', width: 22 },
        { header: 'From', key: 'start', kind: 'date', width: 13 },
        { header: 'To', key: 'end', kind: 'date', width: 13 },
        { header: 'Total days', key: 'totalDays', kind: 'number', width: 10 },
        { header: 'Leave days', key: 'leaveDays', kind: 'number', width: 10 },
        { header: 'Working days', key: 'workingDays', kind: 'number', width: 12 },
        { header: 'Daily wage (₹)', key: 'dailyWage', kind: 'money', width: 13 },
        { header: 'Salary earned (₹)', key: 'earned', kind: 'money', width: 15 },
        { header: 'Extra pay (₹)', key: 'extra', kind: 'money', width: 13 },
        { header: 'Money taken (₹)', key: 'taken', kind: 'money', width: 14 },
        { header: 'Previous balance (₹)', key: 'previous', kind: 'money', width: 16 },
        { header: 'Final settlement (₹)', key: 'final', kind: 'money', width: 16 },
        { header: 'Result', key: 'status', width: 22 },
        { header: 'Paid (₹)', key: 'paidAmount', kind: 'money', width: 12 },
        { header: 'Paid on', key: 'paidOn', kind: 'date', width: 13 },
        { header: 'Method', key: 'method', width: 12 },
        { header: 'Carried forward (₹)', key: 'remaining', kind: 'money', width: 16 },
        { header: 'Saved on', key: 'saved', kind: 'date', width: 13 },
      ],
      rows: calcRows,
    },
  ]);
}

module.exports = { exportAll };
