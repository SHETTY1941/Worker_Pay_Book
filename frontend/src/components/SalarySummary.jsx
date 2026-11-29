import { CheckCircle2 } from 'lucide-react';
import { formatDate, formatDays, formatINR, settlementOf } from '../utils/format';
import { formatQty } from '../utils/categories';
import { methodLabel } from '../utils/slip';
import { useI18n } from '../i18n/I18nProvider.jsx';

function Row({ label, hint, value, className }) {
  return (
    <div className={`ledger-row${className ? ` ${className}` : ''}`}>
      <dt>
        {label}
        {hint && <small>{hint}</small>}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

function DateList({ title, items, empty }) {
  return (
    <div>
      <h3>{title} ({items.length})</h3>
      {items.length ? <ul>{items.map((d) => <li key={d}>{formatDate(d)}</li>)}</ul> : <p className="muted">{empty}</p>}
    </div>
  );
}

function QuantityList({ title, items, unit }) {
  return (
    <div>
      <h3>{title} ({items.length})</h3>
      <ul>
        {items.map((x, i) => (
          <li key={`${x.date}-${i}`}>
            <span>{formatDate(x.date)}{x.reason ? `, ${x.reason}` : ''}</span>
            <span className="num">{formatQty(x.quantity)} {unit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AmountList({ title, items, empty }) {
  return (
    <div>
      <h3>{title} ({items.length})</h3>
      {items.length ? (
        <ul>
          {items.map((x, i) => (
            <li key={`${x.date}-${i}`}>
              <span>{formatDate(x.date)}{x.reason ? `, ${x.reason}` : ''}</span>
              <span className="num">{formatINR(x.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{empty}</p>
      )}
    </div>
  );
}

/** The calculation laid out like a page from the contractor's notebook. */
export default function SalarySummary({ result, printMode = false }) {
  const { t } = useI18n();
  const settlement = settlementOf(result);
  const daily = result.payType === 'DAILY';
  const perUnit = result.payType === 'PER_UNIT';
  const perTask = result.payType === 'PER_TASK';
  const quantityItems = result.quantityItems || [];
  const extra = result.totalExtraPay || 0;
  const previous = result.previousBalance || 0;
  const halfDates = result.halfLeaveDates || [];
  const extraItems = result.extraPayItems || [];

  const details = (
    <div className="ledger-details-grid">
      {perUnit && quantityItems.length > 0 && <QuantityList title={t('summary.recordedDeliveries')} items={quantityItems} unit={result.unitName} />}
      {perTask && <QuantityList title={t('summary.piecesRecorded', { task: result.taskName })} items={quantityItems} unit={result.taskName} />}
      {!perTask && <DateList title={perUnit ? t('summary.notDeliveredDates') : t('summary.leaveDates')} items={result.leaveDates || []} empty={perUnit ? t('summary.allDelivered') : t('summary.noLeave')} />}
      {halfDates.length > 0 && <DateList title={t('summary.halfLeaveDates')} items={halfDates} empty="" />}
      <AmountList title={t('summary.moneyTaken')} items={result.moneyTransactions || []} empty={t('summary.noMoney')} />
      {extraItems.length > 0 && <AmountList title={t('summary.extraPay')} items={extraItems} empty="" />}
    </div>
  );
  const hasDetails = (result.leaveDates || []).length || halfDates.length || (result.moneyTransactions || []).length || extraItems.length || quantityItems.length;

  return (
    <section className={`ledger${printMode ? ' ledger-print' : ''}`} aria-label={t('summary.label')}>
      <header className="ledger-head">
        <div>
          <h2>{result.workerName}</h2>
          <p>{t('slip.period', { start: formatDate(result.startDate), end: formatDate(result.endDate) })}</p>
        </div>
        <p className="ledger-salary">
          {perUnit ? (
            <>
              {t('summary.pricePer', { unit: result.unitName })} <strong>{formatINR(result.unitRate)}</strong>
            </>
          ) : perTask ? (
            <>
              {t('summary.pricePer', { unit: result.taskName })} <strong>{formatINR(result.taskRate)}</strong>
            </>
          ) : (
            <>
              {daily ? t('summary.dailyRate') : t('summary.monthlySalary')} <strong>{formatINR(daily ? result.dailyWage : result.monthlySalary)}</strong>
            </>
          )}
        </p>
      </header>

      <div className="ledger-columns">
        {perUnit ? (
          <dl className="ledger-block">
            <Row label={t('summary.totalDays')} value={result.totalDays} />
            <Row label={t('summary.notDeliveredDays')} value={`− ${result.skippedDays || 0}`} />
            <Row className="ledger-subtotal" label={t('summary.totalDelivered')} hint={result.dailyQuantity ? t('summary.usualQty', { qty: formatQty(result.dailyQuantity), unit: result.unitName }) : null} value={`${formatQty(result.totalQuantity)} ${result.unitName}`} />
          </dl>
        ) : perTask ? (
          <dl className="ledger-block">
            <Row label={t('summary.daysWithWork')} value={result.workingDays} />
            <Row className="ledger-subtotal" label={t('summary.totalPieces', { task: result.taskName })} value={formatQty(result.totalTasks)} />
          </dl>
        ) : (
          <dl className="ledger-block">
            <Row label={t('summary.totalDays')} value={result.totalDays} />
            <Row label={t('summary.leaveDays')} hint={halfDates.length ? t('summary.halfDaysIncluded', { count: halfDates.length }) : null} value={`− ${formatDays(result.leaveDays)}`} />
            <Row className="ledger-subtotal" label={t('summary.workingDays')} value={formatDays(result.workingDays)} />
          </dl>
        )}

        <dl className="ledger-block">
          {perUnit ? (
            <Row label={t('summary.billAmount')} hint={t('summary.billHint', { qty: formatQty(result.totalQuantity), unit: result.unitName, price: formatINR(result.unitRate) })} value={formatINR(result.salaryEarned)} />
          ) : perTask ? (
            <Row label={t('summary.billAmount')} hint={t('summary.billHint', { qty: formatQty(result.totalTasks), unit: result.taskName, price: formatINR(result.taskRate) })} value={formatINR(result.salaryEarned)} />
          ) : (
            <>
              <Row label={t('summary.dailyWage')} hint={daily ? t('summary.dailyRateHint') : t('summary.dailyWageHint', { salary: formatINR(result.monthlySalary) })} value={formatINR(result.dailyWage)} />
              <Row label={t('summary.salaryEarned')} hint={t('summary.salaryEarnedHint', { days: formatDays(result.workingDays) })} value={formatINR(result.salaryEarned)} />
            </>
          )}
          {extra > 0 && <Row className="row-plus" label={t('summary.extraPay')} value={`+ ${formatINR(extra)}`} />}
          <Row label={t('summary.moneyTaken')} value={`− ${formatINR(result.totalMoneyTaken)}`} />
          {previous !== 0 && (
            <Row
              className={previous > 0 ? 'row-plus' : 'row-minus'}
              label={t('summary.previousBalance')}
              hint={t(previous > 0 ? 'summary.previousToWorker' : 'summary.previousFromWorker')}
              value={`${previous > 0 ? '+' : '−'} ${formatINR(Math.abs(previous))}`}
            />
          )}
        </dl>
      </div>

      <div className={`settlement settlement-${settlement.tone}`}>
        <p className="settlement-label">{t(settlement.key)}</p>
        <p className="settlement-amount">{formatINR(Math.abs(result.finalSettlement))}</p>
        <p className="settlement-formula">
          {t(perUnit || perTask ? 'summary.formulaBill' : 'summary.formula', { earned: formatINR(result.salaryEarned), taken: formatINR(result.totalMoneyTaken) })}
          {extra > 0 && ` + ${formatINR(extra)} ${t('summary.extraShort')}`}
          {previous !== 0 && ` ${previous > 0 ? '+' : '−'} ${formatINR(Math.abs(previous))} ${t('summary.previousShort')}`}
        </p>
      </div>

      {result.payment && (
        <div className="payment-line">
          <CheckCircle2 size={20} aria-hidden />
          <div>
            <strong>{t('payment.paidLine', { amount: formatINR(result.payment.amount), date: formatDate(result.payment.paidOn), method: methodLabel(result.payment.method, t) })}</strong>
            {result.payment.note && <span className="muted"> {result.payment.note}</span>}
            <p className="muted">
              {result.payment.remainingBalance === 0
                ? t('payment.fullySettled')
                : t(result.payment.remainingBalance > 0 ? 'payment.carryToWorker' : 'payment.carryFromWorker', { amount: formatINR(Math.abs(result.payment.remainingBalance)) })}
            </p>
          </div>
        </div>
      )}

      {hasDetails ? (
        printMode ? (
          <div className="ledger-details">{details}</div>
        ) : (
          <details className="ledger-details">
            <summary>{t('summary.recordsUsed')}</summary>
            {details}
          </details>
        )
      ) : null}
    </section>
  );
}
