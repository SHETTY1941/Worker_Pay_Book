const mongoose = require('mongoose');
const { PAY_TYPES, GROUPS, CATEGORIES, CUSTOM_CATEGORIES, groupOf } = require('../utils/constants');

const WORKER_STATUS = Object.freeze({ ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' });

const positiveFor = (payType, message) => ({
  validator(v) {
    return this.payType === payType ? typeof v === 'number' && v > 0 : true;
  },
  message,
});

const workerSchema = new mongoose.Schema(
  {
    // The contractor who owns this record. Every query filters by it.
    contractorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: [true, 'Worker name is required.'], trim: true, maxlength: 100 },
    // Required for Work-group workers; optional for home help (e.g. a milkman).
    village: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
      validate: { validator(v) { return this.group === GROUPS.HOME || Boolean(v && v.trim()); }, message: 'Village is required.' },
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: { validator: (v) => v === '' || /^[6-9]\d{9}$/.test(v), message: 'Enter a valid 10-digit mobile number.' },
    },
    // Category and group. Workers saved before categories existed are construction labour (Work).
    category: { type: String, enum: Object.keys(CATEGORIES), default: 'LABOUR' },
    categoryLabel: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
      validate: { validator(v) { return !CUSTOM_CATEGORIES.includes(this.category) || Boolean(v && v.trim()); }, message: 'Enter what kind of worker this is.' },
    },
    group: { type: String, enum: Object.values(GROUPS), default: GROUPS.WORK },

    // Workers created before pay types existed have no payType and are treated as MONTHLY.
    payType: { type: String, enum: Object.values(PAY_TYPES), default: PAY_TYPES.MONTHLY },
    monthlySalary: { type: Number, default: null, validate: positiveFor(PAY_TYPES.MONTHLY, 'Monthly salary must be a positive number.') },
    dailyRate: { type: Number, default: null, validate: positiveFor(PAY_TYPES.DAILY, 'Daily rate must be a positive number.') },
    // Per unit (milk, newspaper, water cans): price per unit and the usual daily quantity.
    unitName: { type: String, trim: true, maxlength: 20, default: '' },
    unitRate: { type: Number, default: null, validate: positiveFor(PAY_TYPES.PER_UNIT, 'Price per unit must be a positive number.') },
    dailyQuantity: { type: Number, default: null, min: 0 },
    // Per task (washing, ironing): price per piece / task.
    taskName: { type: String, trim: true, maxlength: 30, default: '' },
    taskRate: { type: Number, default: null, validate: positiveFor(PAY_TYPES.PER_TASK, 'Price per piece must be a positive number.') },

    status: { type: String, enum: Object.values(WORKER_STATUS), default: WORKER_STATUS.ACTIVE },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

workerSchema.pre('validate', function setGroup(next) {
  this.group = groupOf(this.category);
  if (!CUSTOM_CATEGORIES.includes(this.category)) this.categoryLabel = '';
  next();
});

workerSchema.index({ contractorId: 1, status: 1, name: 1 });
workerSchema.index({ contractorId: 1, group: 1, status: 1 });

module.exports = mongoose.model('Worker', workerSchema);
module.exports.PAY_TYPES = PAY_TYPES;
module.exports.WORKER_STATUS = WORKER_STATUS;
