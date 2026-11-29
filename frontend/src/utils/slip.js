import { formatDate, formatDays, formatINR, settlementOf } from './format';
import { formatQty } from './categories';

const METHOD_KEYS = { CASH: 'payment.cash', UPI: 'payment.upi', BANK: 'payment.bank' };
export const methodLabel = (method, t) => t(METHOD_KEYS[method] || 'payment.cash');

/** Plain-text salary slip for WhatsApp, in the current language. */
export function buildSlipText(r, t) {
  const lines = [
    `*${t(r.payType === 'PER_UNIT' || r.payType === 'PER_TASK' ? 'slip.titleBill' : 'slip.title', { name: r.workerName })}*`,
    t('slip.period', { start: formatDate(r.startDate), end: formatDate(r.endDate) }),
    '',
  ];
  if (r.payType === 'PER_UNIT') {
    lines.push(
      t('slip.delivered', { qty: formatQty(r.totalQuantity), unit: r.unitName, skipped: r.skippedDays || 0 }),
      `${t('summary.billAmount')}: ${formatQty(r.totalQuantity)} × ${formatINR(r.unitRate)} = ${formatINR(r.salaryEarned)}`
    );
  } else if (r.payType === 'PER_TASK') {
    lines.push(`${t('summary.billAmount')}: ${formatQty(r.totalTasks)} ${r.taskName} × ${formatINR(r.taskRate)} = ${formatINR(r.salaryEarned)}`);
  } else {
    lines.push(
      t('slip.days', { working: formatDays(r.workingDays), total: r.totalDays, leave: formatDays(r.leaveDays) }),
      `${t('summary.dailyWage')}: ${formatINR(r.dailyWage)}`,
      `${t('summary.salaryEarned')}: ${formatINR(r.salaryEarned)}`
    );
  }
  if (r.totalExtraPay) lines.push(`${t('summary.extraPay')}: + ${formatINR(r.totalExtraPay)}`);
  lines.push(`${t('summary.moneyTaken')}: − ${formatINR(r.totalMoneyTaken)}`);
  if (r.previousBalance) lines.push(`${t('summary.previousBalance')}: ${r.previousBalance > 0 ? '+' : '−'} ${formatINR(Math.abs(r.previousBalance))}`);
  lines.push('', `*${t(settlementOf(r).key)}: ${formatINR(Math.abs(r.finalSettlement))}*`);
  if (r.payment) {
    lines.push(t('slip.paid', { amount: formatINR(r.payment.amount), date: formatDate(r.payment.paidOn), method: methodLabel(r.payment.method, t) }));
    if (r.payment.remainingBalance) {
      lines.push(t(r.payment.remainingBalance > 0 ? 'slip.carryToWorker' : 'slip.carryFromWorker', { amount: formatINR(Math.abs(r.payment.remainingBalance)) }));
    }
  }
  return lines.join('\n');
}

/** wa.me link; opens the worker's chat when their number is known. */
export function whatsappLink(text, phone) {
  const digits = (phone || '').replace(/\D/g, '');
  const target = digits.length === 10 ? `91${digits}` : '';
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}
