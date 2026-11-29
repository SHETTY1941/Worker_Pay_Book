import { formatINR } from './format';
import { formatQty } from './categories';

/** "₹15,000 per month", "₹60 per litre, usually 1.5 a day", "₹10 per clothes" */
export function payLine(w, t) {
  switch (w?.payType) {
    case 'DAILY':
      return t('worker.perDay', { amount: formatINR(w.dailyRate) });
    case 'PER_UNIT':
      return w.dailyQuantity
        ? t('pay.perUnitUsual', { amount: formatINR(w.unitRate), unit: w.unitName, qty: formatQty(w.dailyQuantity) })
        : t('pay.perUnit', { amount: formatINR(w.unitRate), unit: w.unitName });
    case 'PER_TASK':
      return t('pay.perTask', { amount: formatINR(w.taskRate), task: w.taskName });
    default:
      return t('worker.perMonth', { amount: formatINR(w?.monthlySalary) });
  }
}

/** Label for a record, worded for the kind of worker. */
export function entryTypeLabel(entry, worker, t) {
  if (entry.type === 'LEAVE') {
    if (worker?.payType === 'PER_UNIT') return t('type.NOT_DELIVERED');
    return entry.leaveDuration === 'HALF' ? t('type.HALF_LEAVE') : t('type.LEAVE');
  }
  if (entry.type === 'QUANTITY') return t('type.QUANTITY');
  if (entry.type === 'TASK') return worker?.taskName ? worker.taskName.charAt(0).toUpperCase() + worker.taskName.slice(1) : t('type.TASK');
  return t(`type.${entry.type}`);
}

/** "2.5 litre", "25 clothes" */
export function quantityText(quantity, worker) {
  const unit = worker?.payType === 'PER_TASK' ? worker.taskName : worker?.unitName;
  return `${formatQty(quantity)} ${unit || ''}`.trim();
}
