const ENTRY_TYPES = Object.freeze({
  LEAVE: 'LEAVE', // absent / not delivered
  MONEY_TAKEN: 'MONEY_TAKEN', // advance
  EXTRA_PAY: 'EXTRA_PAY', // overtime, extra work
  QUANTITY: 'QUANTITY', // per-unit workers: how much was delivered that day (overrides the usual quantity)
  TASK: 'TASK', // per-task workers: how many pieces / tasks that day
});
const LEAVE_DURATIONS = Object.freeze({ FULL: 'FULL', HALF: 'HALF' });
const PAYMENT_METHODS = Object.freeze(['CASH', 'UPI', 'BANK']);

const PAY_TYPES = Object.freeze({ MONTHLY: 'MONTHLY', DAILY: 'DAILY', PER_UNIT: 'PER_UNIT', PER_TASK: 'PER_TASK' });

// Every worker has a category; each category belongs to the Work or the Home group.
const GROUPS = Object.freeze({ WORK: 'WORK', HOME: 'HOME' });
const CATEGORIES = Object.freeze({
  LABOUR: 'WORK',
  MASON: 'WORK',
  HELPER: 'WORK',
  CARPENTER: 'WORK',
  OTHER_WORK: 'WORK',
  MAID: 'HOME',
  COOK: 'HOME',
  DRIVER: 'HOME',
  MILK: 'HOME',
  NEWSPAPER: 'HOME',
  WASHING: 'HOME',
  WATCHMAN: 'HOME',
  OTHER_HOME: 'HOME',
});
const CUSTOM_CATEGORIES = Object.freeze(['OTHER_WORK', 'OTHER_HOME']);
const groupOf = (category) => CATEGORIES[category] || GROUPS.WORK;

module.exports = { ENTRY_TYPES, LEAVE_DURATIONS, PAYMENT_METHODS, PAY_TYPES, GROUPS, CATEGORIES, CUSTOM_CATEGORIES, groupOf };
