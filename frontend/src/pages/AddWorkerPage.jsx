import { useNavigate, useSearchParams } from 'react-router-dom';
import WorkerForm from '../components/WorkerForm.jsx';
import BackLink from '../components/BackLink.jsx';
import { createWorker } from '../services/workerService';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function AddWorkerPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const [params] = useSearchParams();
  // Coming from the Home filter starts the form on Home.
  const home = params.get('group') === 'HOME';

  const handleSubmit = async (values) => {
    const res = await createWorker(values);
    toast.success(t('worker.added', { name: res.data.name }));
    navigate(home ? '/?group=HOME' : '/');
  };

  return (
    <div className="narrow">
      <BackLink to="/">{t('nav.workers')}</BackLink>
      <h1>{t('worker.addTitle')}</h1>
      <WorkerForm
        initialValues={home ? { group: 'HOME', category: 'MAID', payType: 'MONTHLY' } : undefined}
        submitLabel={t('dashboard.add')}
        busyLabel={t('common.saving')}
        onSubmit={handleSubmit}
        onCancel={() => navigate(home ? '/?group=HOME' : '/')}
      />
    </div>
  );
}
