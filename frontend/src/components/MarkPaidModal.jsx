import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import FormField from './FormField.jsx';
import { markPaid } from '../services/salaryService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { formatINR, todayISO } from '../utils/format';
import { validateAmount } from '../utils/validation';
import { useI18n } from '../i18n/I18nProvider.jsx';

const METHODS = ['CASH', 'UPI', 'BANK'];
const METHOD_KEYS = { CASH: 'payment.cash', UPI: 'payment.upi', BANK: 'payment.bank' };

export default function MarkPaidModal({ calculation, onClose, onPaid }) {
  const { t } = useI18n();
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (calculation) {
      setValues({ amount: String(Math.abs(calculation.finalSettlement)), paidOn: todayISO(), method: 'CASH', note: '' });
      setErrors({});
    }
  }, [calculation]);

  if (!calculation || !values) return null;

  const final = calculation.finalSettlement;
  const max = Math.abs(final);
  const amountNum = Number(values.amount) || 0;
  const remaining = final > 0 ? final - amountNum : final < 0 ? final + amountNum : 0;
  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined, form: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = {};
    const amountError = validateAmount(values.amount, t, { allowZero: true });
    if (amountError) found.amount = amountError;
    else if (amountNum > max + 1e-9) found.amount = t('payment.tooMuch', { max: formatINR(max) });
    if (!values.paidOn) found.paidOn = t('validation.dateRequired');
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await markPaid(calculation._id, { amount: amountNum, paidOn: values.paidOn, method: values.method, note: values.note.trim() });
      onPaid(t('payment.recorded'));
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
    } finally {
      setSaving(false);
    }
  };

  const amountLabel = final < 0 ? t('payment.amountBack') : t('payment.amountPaid');

  return (
    <Modal
      open
      title={final === 0 ? t('payment.markSettled') : t('payment.markPaid')}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </button>
          <button type="submit" form="mark-paid-form" className="btn btn-primary" disabled={saving}>
            {saving ? t('common.saving') : t('payment.confirm')}
          </button>
        </>
      }
    >
      <form id="mark-paid-form" onSubmit={handleSubmit} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}

        <p className="pay-due">
          {t(final > 0 ? 'payment.dueToWorker' : final < 0 ? 'payment.dueFromWorker' : 'payment.nothingDue', { amount: formatINR(max) })}
        </p>

        {final !== 0 && (
          <FormField id="pay-amount" label={amountLabel} required hint={t('payment.partialHint')} error={errors.amount}>
            <input id="pay-amount" type="number" inputMode="decimal" min="0" step="0.01" value={values.amount} onChange={set('amount')} aria-invalid={!!errors.amount} />
          </FormField>
        )}

        <FormField id="pay-date" label={t('payment.date')} required error={errors.paidOn}>
          <input id="pay-date" type="date" value={values.paidOn} onChange={set('paidOn')} aria-invalid={!!errors.paidOn} />
        </FormField>

        <fieldset className="segmented segmented-3">
          <legend>{t('payment.method')}</legend>
          {METHODS.map((m) => (
            <label key={m} className={values.method === m ? 'is-active primary' : ''}>
              <input type="radio" name="method" value={m} checked={values.method === m} onChange={set('method')} />
              {t(METHOD_KEYS[m])}
            </label>
          ))}
        </fieldset>

        <FormField id="pay-note" label={t('payment.note')} optional error={errors.note}>
          <input id="pay-note" value={values.note} onChange={set('note')} maxLength={200} placeholder={t('payment.notePlaceholder')} />
        </FormField>

        {final !== 0 && Math.abs(remaining) > 0.004 && amountNum <= max && (
          <p className="note">
            {t(remaining > 0 ? 'payment.willCarryToWorker' : 'payment.willCarryFromWorker', { amount: formatINR(Math.abs(remaining)) })}
          </p>
        )}
        <p className="field-hint">{t('payment.lockHint')}</p>
      </form>
    </Modal>
  );
}
