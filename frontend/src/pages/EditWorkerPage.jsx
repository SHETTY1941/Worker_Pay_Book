import { useNavigate, useParams } from 'react-router-dom';
import useApi from '../hooks/useApi';
import WorkerForm from '../components/WorkerForm.jsx';
import BackLink from '../components/BackLink.jsx';
import { Loader, ErrorState } from '../components/StateViews.jsx';
import { getWorker, updateWorker } from '../services/workerService';
import { getErrorMessage, isNotFound } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import NotFoundPage from './NotFoundPage.jsx';

export default function EditWorkerPage() {
  const { workerId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const { data: worker, loading, error, reload } = useApi(() => getWorker(workerId), [workerId]);

  if (loading && !worker) return <Loader />;
  if (error) return isNotFound(error) ? <NotFoundPage what="worker" /> : <ErrorState message={getErrorMessage(error, t)} onRetry={reload} />;

  const handleSubmit = async (values) => {
    await updateWorker(workerId, values);
    toast.success(t('worker.updated'));
    navigate(`/workers/${workerId}`);
  };

  return (
    <div className="narrow">
      <BackLink to={`/workers/${workerId}`}>{worker.name}</BackLink>
      <h1>{t('worker.editTitle')}</h1>
      <p className="page-sub">{t('worker.editNote')}</p>
      <WorkerForm
        initialValues={{
          name: worker.name,
          village: worker.village || '',
          phone: worker.phone || '',
          group: worker.group || 'WORK',
          category: worker.category || 'LABOUR',
          categoryLabel: worker.categoryLabel || '',
          payType: worker.payType || 'MONTHLY',
          monthlySalary: worker.monthlySalary ? String(worker.monthlySalary) : '',
          dailyRate: worker.dailyRate ? String(worker.dailyRate) : '',
          unitName: worker.unitName || '',
          unitRate: worker.unitRate ? String(worker.unitRate) : '',
          dailyQuantity: worker.dailyQuantity !== null && worker.dailyQuantity !== undefined ? String(worker.dailyQuantity) : '',
          taskName: worker.taskName || '',
          taskRate: worker.taskRate ? String(worker.taskRate) : '',
        }}
        submitLabel={t('common.saveChanges')}
        busyLabel={t('common.saving')}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/workers/${workerId}`)}
      />
    </div>
  );
}
