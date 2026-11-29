import { Link, useParams } from 'react-router-dom';
import { Calculator, CheckCircle2, ChevronRight, History } from 'lucide-react';
import useApi from '../hooks/useApi';
import { getWorker } from '../services/workerService';
import { getCalculations } from '../services/salaryService';
import { getErrorMessage, isNotFound } from '../services/api';
import { formatDate, formatDateTime, formatDays, formatINR, settlementOf } from '../utils/format';
import { formatQty } from '../utils/categories';
import { useI18n } from '../i18n/I18nProvider.jsx';
import BackLink from '../components/BackLink.jsx';
import { ErrorState, EmptyState } from '../components/StateViews.jsx';
import { SkeletonRows } from '../components/Skeleton.jsx';
import NotFoundPage from './NotFoundPage.jsx';

export default function CalculationHistoryPage() {
  const { workerId } = useParams();
  const { t } = useI18n();
  const workerReq = useApi(() => getWorker(workerId), [workerId]);
  const calcReq = useApi(() => getCalculations(workerId), [workerId]);

  const anyError = workerReq.error || calcReq.error;
  if ((workerReq.loading && !workerReq.data) || (calcReq.loading && !calcReq.data)) return <SkeletonRows count={4} />;
  if (anyError) {
    return isNotFound(anyError) ? (
      <NotFoundPage what="worker" />
    ) : (
      <ErrorState message={getErrorMessage(anyError, t)} onRetry={() => { workerReq.reload(); calcReq.reload(); }} />
    );
  }

  const worker = workerReq.data;
  const calculations = calcReq.data;

  return (
    <>
      <BackLink to={`/workers/${workerId}`}>{worker.name}</BackLink>
      <div className="page-head">
        <div>
          <h1>{t('worker.savedCalculations')}</h1>
          <p className="page-sub">{worker.name}</p>
        </div>
        <Link to={`/workers/${workerId}/calculate`} className="btn btn-primary">
          <Calculator size={18} aria-hidden /> {t('worker.calculate')}
        </Link>
      </div>

      {calculations.length === 0 ? (
        <EmptyState icon={History} title={t('history.empty')} text={t('history.emptyText')} />
      ) : (
        <ul className="history-list">
          {calculations.map((c) => {
            const s = settlementOf(c);
            const meta =
              c.payType === 'PER_UNIT'
                ? t('history.metaQty', { qty: formatQty(c.totalQuantity), unit: c.unitName, saved: formatDateTime(c.calculatedAt) })
                : c.payType === 'PER_TASK'
                  ? t('history.metaQty', { qty: formatQty(c.totalTasks), unit: c.taskName, saved: formatDateTime(c.calculatedAt) })
                  : t('history.meta', { days: formatDays(c.workingDays), saved: formatDateTime(c.calculatedAt) });
            return (
              <li key={c._id}>
                <Link to={`/calculations/${c._id}`} className="history-item">
                  <span className="history-period">
                    <strong>{t('slip.period', { start: formatDate(c.startDate), end: formatDate(c.endDate) })}</strong>
                    <small>{meta}</small>
                    {c.payment ? (
                      <span className="paid-chip">
                        <CheckCircle2 size={14} aria-hidden /> {t('history.paid', { date: formatDate(c.payment.paidOn) })}
                      </span>
                    ) : (
                      <span className="unpaid-chip">{t('history.notPaid')}</span>
                    )}
                  </span>
                  <span className={`history-amount tone-${s.tone}`}>
                    <strong>{formatINR(Math.abs(c.finalSettlement))}</strong>
                    <small>{t(s.key)}</small>
                  </span>
                  <ChevronRight size={20} className="history-chevron" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
