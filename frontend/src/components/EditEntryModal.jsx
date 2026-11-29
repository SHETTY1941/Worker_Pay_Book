import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import FormField from './FormField.jsx';
import LeaveChoice from './LeaveChoice.jsx';
import { updateEntry } from '../services/entryService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { formatDate, toInputDate } from '../utils/format';
import { validateAmount, validateQuantity } from '../utils/validation';
import { entryTypeLabel } from '../utils/pay';
import { useI18n } from '../i18n/I18nProvider.jsx';

const TONE = { LEAVE: 'leave', MONEY_TAKEN: 'money', EXTRA_PAY: 'extra', QUANTITY: 'primary', TASK: 'primary' };
const typesFor = (worker) => {
  if (worker?.payType === 'PER_UNIT') return ['QUANTITY', 'LEAVE', 'MONEY_TAKEN', 'EXTRA_PAY'];
  if (worker?.payType === 'PER_TASK') return ['TASK', 'MONEY_TAKEN', 'EXTRA_PAY'];
  return ['LEAVE', 'MONEY_TAKEN', 'EXTRA_PAY'];
};

/** Edits exactly one record, identified by its own id. */
export default function EditEntryModal({ entry, worker, settledUpTo, onClose, onSaved }) {
  const { t } = useI18n();
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (entry) {
      setValues({
        type: entry.type,
        leaveDuration: entry.leaveDuration || 'FULL',
        date: toInputDate(entry.date),
        reason: entry.reason || '',
        amount: entry.amount ?? '',
        quantity: entry.quantity ?? '',
      });
      setErrors({});
    }
  }, [entry]);

  if (!entry || !values) return null;

  const setField = (field, value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((er) => ({ ...er, [field]: undefined, form: undefined }));
  };
  const set = (field) => (e) => setField(field, e.target.value);
  const hasQuantity = values.type === 'QUANTITY' || values.type === 'TASK';
  const hasAmount = values.type === 'MONEY_TAKEN' || values.type === 'EXTRA_PAY';
  const TYPES = typesFor(worker);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!values.date) found.date = t('validation.dateRequired');
    else if (settledUpTo && values.date <= settledUpTo) found.date = t('entry.dateLocked', { date: formatDate(settledUpTo) });
    if (hasAmount) {
      const amountError = validateAmount(values.amount, t);
      if (amountError) found.amount = amountError;
    }
    if (hasQuantity) {
      const q = validateQuantity(values.quantity, t);
      if (q) found.quantity = q;
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await updateEntry(entry._id, {
        type: values.type,
        date: values.date,
        reason: values.reason.trim(),
        ...(hasAmount ? { amount: Number(values.amount) } : hasQuantity ? { quantity: Number(values.quantity) } : { leaveDuration: values.leaveDuration }),
      });
      onSaved(t('entry.updated'));
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={t('entry.editTitle')}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </button>
          <button type="submit" form="edit-entry-form" className="btn btn-primary" disabled={saving}>
            {saving ? t('common.saving') : t('common.saveChanges')}
          </button>
        </>
      }
    >
      <form id="edit-entry-form" onSubmit={handleSubmit} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}

        <fieldset className={`segmented segmented-${TYPES.length}`}>
          <legend>{t('entry.type')}</legend>
          {TYPES.map((type) => (
            <label key={type} className={values.type === type ? `is-active ${TONE[type]}` : ''}>
              <input type="radio" name="type" value={type} checked={values.type === type} onChange={set('type')} />
              {entryTypeLabel({ type, leaveDuration: 'FULL' }, worker, t)}
            </label>
          ))}
        </fieldset>

        {values.type === 'LEAVE' && worker?.payType !== 'PER_UNIT' && (
          <div className="field">
            <span className="field-label">{t('leave.duration')}</span>
            <LeaveChoice name="edit-leave" value={values.leaveDuration} allowNone={false} onChange={(v) => setField('leaveDuration', v)} />
          </div>
        )}

        <FormField id="edit-date" label={t('entry.date')} required error={errors.date}>
          <input id="edit-date" type="date" value={values.date} onChange={set('date')} aria-invalid={!!errors.date} />
        </FormField>

        {hasQuantity && (
          <FormField id="edit-quantity" label={values.type === 'TASK' ? t('entry.taskCount', { task: worker?.taskName }) : t('entry.deliveredQty', { unit: worker?.unitName })} required error={errors.quantity}>
            <input id="edit-quantity" type="number" inputMode="decimal" min="0.01" step="0.25" value={values.quantity} onChange={set('quantity')} aria-invalid={!!errors.quantity} />
          </FormField>
        )}

        {hasAmount && (
          <FormField id="edit-amount" label={t('entry.amount')} required error={errors.amount}>
            <input id="edit-amount" type="number" inputMode="decimal" min="1" step="0.01" value={values.amount} onChange={set('amount')} aria-invalid={!!errors.amount} />
          </FormField>
        )}

        <FormField id="edit-reason" label={t('entry.reason')} optional error={errors.reason}>
          <input id="edit-reason" value={values.reason} onChange={set('reason')} maxLength={200} />
        </FormField>

        <p className="field-hint">{t('entry.onlyThis')}</p>
      </form>
    </Modal>
  );
}
