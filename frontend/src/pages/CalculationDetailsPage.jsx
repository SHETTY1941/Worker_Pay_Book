import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calculator, Lock, Trash2, Undo2, Wallet } from 'lucide-react';
import useApi from '../hooks/useApi';
import { getCalculation, deleteCalculation, undoPayment } from '../services/salaryService';
import { getWorker } from '../services/workerService';
import { getErrorMessage, isNotFound } from '../services/api';
import { formatDate, formatDateTime } from '../utils/format';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import BackLink from '../components/BackLink.jsx';
import SalarySummary from '../components/SalarySummary.jsx';
import SlipActions from '../components/SlipActions.jsx';
import MarkPaidModal from '../components/MarkPaidModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { Loader, ErrorState } from '../components/StateViews.jsx';
import NotFoundPage from './NotFoundPage.jsx';

export default function CalculationDetailsPage() {
  const { calculationId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const { data: calc, loading, error, reload } = useApi(() => getCalculation(calculationId), [calculationId]);
  const workerReq = useApi(() => (calc ? getWorker(calc.workerId) : Promise.resolve({ data: null })), [calc?.workerId]);
  const [paying, setPaying] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'undo' | 'delete'
  const [busy, setBusy] = useState(false);

  if (loading && !calc) return <Loader />;
  if (error) return isNotFound(error) ? <NotFoundPage what="calculation" /> : <ErrorState message={getErrorMessage(error, t)} onRetry={reload} />;

  const actions = calc.actions || {};
  const phone = workerReq.data?.phone;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      if (confirm === 'undo') {
        await undoPayment(calc._id);
        toast.success(t('payment.undone'));
        setConfirm(null);
        reload();
      } else {
        await deleteCalculation(calc._id);
        toast.success(t('calc.deleted'));
        navigate(`/workers/${calc.workerId}/calculations`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <BackLink to={`/workers/${calc.workerId}/calculations`}>{t('worker.savedCalculations')}</BackLink>
      <div className="page-head">
        <div>
          <h1>{t('calc.savedTitle')}</h1>
          <p className="page-sub snapshot-note">
            <Lock size={15} aria-hidden /> {t('calc.snapshotNote', { date: formatDateTime(calc.calculatedAt) })}
          </p>
        </div>
      </div>

      <SalarySummary result={calc} />

      <div className="result-actions">
        <SlipActions result={calc} phone={phone} />
        {actions.canMarkPaid && (
          <button type="button" className="btn btn-primary" onClick={() => setPaying(true)}>
            <Wallet size={18} aria-hidden /> {calc.finalSettlement === 0 ? t('payment.markSettled') : t('payment.markPaid')}
          </button>
        )}
      </div>

      {!calc.payment && !actions.canMarkPaid && (
        <div className="banner banner-info">
          <span>{t('calc.cannotPay')}</span>
          <Link to={`/workers/${calc.workerId}/calculate`} className="btn btn-secondary btn-sm">
            <Calculator size={16} aria-hidden /> {t('calc.calculateAgain')}
          </Link>
        </div>
      )}

      <div className="minor-actions">
        {actions.canUndoPayment && (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm('undo')}>
            <Undo2 size={17} aria-hidden /> {t('payment.undo')}
          </button>
        )}
        {actions.canDelete && (
          <button type="button" className="btn btn-ghost btn-ghost-danger" onClick={() => setConfirm('delete')}>
            <Trash2 size={17} aria-hidden /> {t('calc.delete')}
          </button>
        )}
      </div>

      {paying && (
        <MarkPaidModal
          calculation={calc}
          onClose={() => setPaying(false)}
          onPaid={(message) => {
            setPaying(false);
            toast.success(message);
            reload();
          }}
        />
      )}

      <ConfirmDialog
        open={confirm === 'undo'}
        title={t('payment.undoTitle')}
        confirmLabel={t('payment.undo')}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        <p>{t('payment.undoText', { date: calc.payment ? formatDate(calc.payment.paidOn) : '' })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'delete'}
        title={t('calc.deleteTitle')}
        confirmLabel={t('calc.delete')}
        busyLabel={t('common.deleting')}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        <p>{t('calc.deleteText')}</p>
      </ConfirmDialog>
    </>
  );
}
