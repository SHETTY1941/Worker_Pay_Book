const mongoose = require('mongoose');
const { ENTRY_TYPES, LEAVE_DURATIONS } = require('../utils/constants');

const MONEY_TYPES = [ENTRY_TYPES.MONEY_TAKEN, ENTRY_TYPES.EXTRA_PAY];
const COUNT_TYPES = [ENTRY_TYPES.QUANTITY, ENTRY_TYPES.TASK];

// One document per event. A worker can have any number of entries on the same date:
// there is deliberately NO unique index on { workerId, date }.
const workEntrySchema = new mongoose.Schema(
  {
    // The contractor who owns this record. Every query filters by it.
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true },
    date: { type: Date, required: [true, 'Date is required.'] },
    type: {
      type: String,
      enum: { values: Object.values(ENTRY_TYPES), message: 'Unknown entry type.' },
      required: true,
    },
    // Only for LEAVE. Older leave entries have no value and count as FULL.
    leaveDuration: { type: String, enum: [...Object.values(LEAVE_DURATIONS), null], default: null },
    reason: { type: String, trim: true, maxlength: 200, default: '' },
    // Money amount: only for money taken and extra pay.
    amount: {
      type: Number,
      default: null,
      validate: {
        validator(value) {
          if (MONEY_TYPES.includes(this.type)) return typeof value === 'number' && value > 0;
          return value === null || value === undefined;
        },
        message(props) {
          return props.value === null || props.value === undefined
            ? 'Amount is required and must be positive.'
            : 'Only money taken and extra pay have an amount.';
        },
      },
    },
    // Quantity: only for QUANTITY (units delivered) and TASK (pieces done).
    quantity: {
      type: Number,
      default: null,
      validate: {
        validator(value) {
          if (COUNT_TYPES.includes(this.type)) return typeof value === 'number' && value > 0;
          return value === null || value === undefined;
        },
        message: 'A quantity greater than zero is required.',
      },
    },
  },
  { timestamps: true }
);

workEntrySchema.pre('validate', function setLeaveDuration(next) {
  if (this.type === ENTRY_TYPES.LEAVE) {
    if (!this.leaveDuration) this.leaveDuration = LEAVE_DURATIONS.FULL;
  } else {
    this.leaveDuration = null;
  }
  next();
});

// Non-unique index for listing a worker's entries and for date-range queries.
workEntrySchema.index({ workerId: 1, date: -1, createdAt: -1 });
workEntrySchema.index({ contractorId: 1, date: 1 });

module.exports = mongoose.model('WorkEntry', workEntrySchema);
