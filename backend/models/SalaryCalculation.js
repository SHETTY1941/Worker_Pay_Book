const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    // Always positive. For a positive settlement it is money given to the worker;
    // for a negative settlement it is money the worker gave back.
    amount: { type: Number, required: true, min: 0 },
    paidOn: { type: Date, required: true },
    method: { type: String, enum: ['CASH', 'UPI', 'BANK'], required: true },
    note: { type: String, trim: true, maxlength: 200, default: '' },
    // finalSettlement minus what was settled now; carried into the next period.
    remainingBalance: { type: Number, required: true },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// A frozen snapshot. Nothing here is recalculated after saving, so editing the worker
// or their entries later never changes a saved calculation.
const salaryCalculationSchema = new mongoose.Schema(
  {
    // The contractor who owns this record. Every query filters by it.
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true },
    workerName: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    payType: { type: String, enum: ['MONTHLY', 'DAILY', 'PER_UNIT', 'PER_TASK'], default: 'MONTHLY' },
    category: { type: String, default: 'LABOUR' },
    categoryLabel: { type: String, default: '' },
    group: { type: String, enum: ['WORK', 'HOME'], default: 'WORK' },
    // Per unit (milk...) and per task (washing...) details, copied at the time of the calculation.
    unitName: { type: String, default: '' },
    unitRate: { type: Number, default: null },
    dailyQuantity: { type: Number, default: null },
    totalQuantity: { type: Number, default: null },
    deliveredDays: { type: Number, default: null },
    skippedDays: { type: Number, default: null },
    taskName: { type: String, default: '' },
    taskRate: { type: Number, default: null },
    totalTasks: { type: Number, default: null },
    monthlySalary: { type: Number, default: null },
    totalDays: { type: Number, required: true, min: 1 },
    leaveDays: { type: Number, required: true, min: 0 },
    workingDays: { type: Number, required: true, min: 0 },
    dailyWage: { type: Number, required: true },
    salaryEarned: { type: Number, required: true },
    totalExtraPay: { type: Number, default: 0 },
    totalMoneyTaken: { type: Number, required: true },
    previousBalance: { type: Number, default: 0 },
    // The paid calculation whose remaining balance was carried in (null if none).
    previousCalculationId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalaryCalculation', default: null },
    finalSettlement: { type: Number, required: true },
    settlementStatus: {
      type: String,
      enum: ['CONTRACTOR_PAYS', 'WORKER_OWES', 'SETTLED'],
      required: true,
    },
    leaveDates: [{ type: String }],
    halfLeaveDates: [{ type: String }],
    moneyTransactions: [
      { _id: false, date: { type: String, required: true }, amount: { type: Number, required: true }, reason: { type: String, default: '' } },
    ],
    quantityItems: [
      { _id: false, date: { type: String, required: true }, quantity: { type: Number, required: true }, reason: { type: String, default: '' } },
    ],
    extraPayItems: [
      { _id: false, date: { type: String, required: true }, amount: { type: Number, required: true }, reason: { type: String, default: '' } },
    ],
    payment: { type: paymentSchema, default: null },
    calculatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

salaryCalculationSchema.index({ contractorId: 1, workerId: 1, calculatedAt: -1 });
salaryCalculationSchema.index({ workerId: 1, 'payment.paidOn': 1, endDate: -1 });

module.exports = mongoose.model('SalaryCalculation', salaryCalculationSchema);
