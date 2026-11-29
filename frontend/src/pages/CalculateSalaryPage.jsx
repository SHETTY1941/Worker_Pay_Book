import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calculator, History, Info, Save } from 'lucide-react';
import useApi from '../hooks/useApi';
import { getWorker } from '../services/workerService';
import { calculateSalary, saveCalculation } from '../services/salaryService';
import { getErrorMessage, getFieldErrors, isNotFound } from '../services/api';
import { addDaysISO, firstOfMonthISO, formatDate, todayISO } from '../utils/format';
import { payLine } from '../utils/pay';
import { validateDateRange } from '../utils/validation';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import BackLink from '../components/BackLink.jsx';
import FormField from '../components/FormField.jsx';
import SalarySummary from '../components/SalarySummary.jsx';
import SlipActions from '../components/SlipActions.jsx';
import { Loader, ErrorState } from '../components/StateViews.jsx';
import NotFoundPage from './NotFoundPage.jsx';

function defaultRange(settledUpTo) {
  const today = todayISO();
  if (!settledUpTo) return { startDate: firstOfMonthISO(), endDate: today };
  const start = addDaysISO(settledUpTo, 1);
  return { startDate: start, endDate: today >= start ? today : start };
}

export default function CalculateSalaryPage() {
  const { workerId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const [range, setRange] = useState(null);
  const { data: worker, loading, error, reload } = useApi(async () => {
    const res = await getWorker(workerId);
    setRange((r) => r || defaultRange(res.data.settlement?.settledUpTo));
    return res;
  }, [workerId]);

  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);

  if (loading && !worker) return <Loader />;
  if (error) return isNotFound(error) ? <NotFoundPage what="worker" /> : <ErrorState message={getErrorMessage(error, t)} onRetry={reload} />;
  if (!range) return <Loader />;

  const settledUpTo = worker.settlement?.settledUpTo;
  const counted = worker.payType === 'PER_UNIT' || worker.payType === 'PER_TASK';

  const set = (field) => (e) => {
    setRange((r) => ({ ...r, [field]: e.target.value }));
    setErrors({});
    setResult(null); // a result shown for different dates would be misleading
  };

  const handleCalculate = async (e) => {
    e.preventDefault();
    const found = validateDateRange(range.startDate, range.endDate, t);
    if (!found.startDate && settledUpTo && range.startDate <= settledUpTo) found.startDate = t('calc.startAfterSettled', { date: formatDate(settledUpTo) });
    setErrors(found);
    if (Object.keys(found).length) return;

    setCalculating(true);
    try {
      const res = await calculateSalary(workerId, range);
      setResult(res.data);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
      setResult(null);
    } finally {
      setCalculating(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // The server recalculates from the database before saving.
      const res = await saveCalculation(workerId, range);
      toast.success(t('calc.saved'));
      navigate(`/calculations/${res.data._id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      setSaving(false);
    }
  };

  return (
    <>
      <BackLink to={`/workers/${workerId}`}>{worker.name}</BackLink>
      <div className="page-head">
        <div>
          <h1>{counted ? t('calc.titleBill') : t('calc.title')}</h1>
          <p className="page-sub">
            {worker.name}, {payLine(worker, t)}
          </p>
        </div>
        <Link to={`/workers/${workerId}/calculations`} className="btn btn-secondary">
          <History size={18} aria-hidden /> {t('worker.savedCalculations')}
        </Link>
      </div>

      {settledUpTo && (
        <p className="banner banner-info">
          <Info size={18} aria-hidden /> {t('calc.settledInfo', { date: formatDate(settledUpTo) })}
        </p>
      )}

      <form className="range-form" onSubmit={handleCalculate} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <FormField id="startDate" label={t('calc.start')} required error={errors.startDate}>
          <input id="startDate" type="date" value={range.startDate} min={settledUpTo ? addDaysISO(settledUpTo, 1) : undefined} onChange={set('startDate')} aria-invalid={!!errors.startDate} />
        </FormField>
        <FormField id="endDate" label={t('calc.end')} required error={errors.endDate}>
          <input id="endDate" type="date" value={range.endDate} min={range.startDate || undefined} onChange={set('endDate')} aria-invalid={!!errors.endDate} />
        </FormField>
        <button type="submit" className="btn btn-primary btn-lg" disabled={calculating}>
          <Calculator size={19} aria-hidden /> {calculating ? t('calc.calculating') : t('calc.calculate')}
        </button>
        <p className="field-hint range-hint">{t('calc.inclusive')}</p>
      </form>

      {result && (
        <>
          <SalarySummary result={result} />
          <div className="result-actions">
            <SlipActions result={result} phone={worker.phone} />
            <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
              <Save size={18} aria-hidden /> {saving ? t('common.saving') : t('calc.save')}
            </button>
          </div>
          <p className="field-hint result-hint">{t('calc.saveHint')}</p>
        </>
      )}
    </>
  );
}
