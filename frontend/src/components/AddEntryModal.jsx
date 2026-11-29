import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import FormField from './FormField.jsx';
import LeaveChoice from './LeaveChoice.jsx';
import { createEntry } from '../services/entryService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { formatDate, todayISO } from '../utils/format';
import { validateAmount, validateQuantity } from '../utils/validation';
import { formatQty } from '../utils/categories';
import { useI18n } from '../i18n/I18nProvider.jsx';

const blank = () => ({ date: todayISO(), leave: '', reason: '', amount: '', extraPay: '', quantity: '' });

/**
 * One form, up to three records: leave (half or full day), money taken and extra pay.
 * They are saved as separate records that can share a date.
 */
export default function AddEntryModal({ open, worker, settledUpTo, onClose, onSaved }) {
  const workerId = worker?._id;
  const perUnit = worker?.payType === 'PER_UNIT';
  const perTask = worker?.payType === 'PER_TASK';
  const { t } = useI18n();
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(blank());
      setErrors({});
    }
  }, [open]);

  const setField = (field, value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((er) => ({ ...er, [field]: undefined, entry: undefined }));
  };
  const set = (field) => (e) => setField(field, e.target.value);

  const validate = () => {
    const found = {};
    if (!values.date) found.date = t('validation.dateRequired');
    else if (settledUpTo && values.date <= settledUpTo) found.date = t('entry.dateLocked', { date: formatDate(settledUpTo) });
    for (const field of ['amount', 'extraPay']) {
      if (values[field] !== '') {
        const e = validateAmount(values[field], t);
        if (e) found[field] = e;
      }
    }
    if (values.quantity !== '') {
      const e = validateQuantity(values.quantity, t);
      if (e) found.quantity = e;
    }
    if (perUnit && values.leave && values.quantity !== '') found.quantity = t('entry.notBoth');
    if (!values.leave && values.amount === '' && values.extraPay === '' && values.quantity === '') found.entry = t('entry.nothingEntered');
    return found;
  };

  const count = (values.leave ? 1 : 0) + (values.amount !== '' ? 1 : 0) + (values.extraPay !== '' ? 1 : 0) + (values.quantity !== '' ? 1 : 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await createEntry(workerId, {
        date: values.date,
        leave: values.leave || 'NONE',
        reason: values.reason.trim(),
        amount: values.amount === '' ? null : Number(values.amount),
        extraPay: values.extraPay === '' ? null : Number(values.extraPay),
        quantity: values.quantity === '' ? null : Number(values.quantity),
      });
      onSaved(count > 1 ? t('entry.savedMany', { count }) : t('entry.saved'));
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { entry: getErrorMessage(err, t) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('entry.addTitle')}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </button>
          <button type="submit" form="add-entry-form" className="btn btn-primary" disabled={saving}>
            {saving ? t('common.saving') : t('entry.save')}
          </button>
        </>
      }
    >
      <form id="add-entry-form" onSubmit={handleSubmit} noValidate>
        {errors.entry && <p className="form-error" role="alert">{errors.entry}</p>}

        <FormField id="entry-date" label={t('entry.date')} required error={errors.date}>
          <input id="entry-date" type="date" value={values.date} onChange={set('date')} aria-invalid={!!errors.date} />
        </FormField>

        {perUnit && (
          <>
            <label className={`check-tile${values.leave ? ' is-checked' : ''}`}>
              <input type="checkbox" checked={values.leave === 'FULL'} onChange={(e) => setField('leave', e.target.checked ? 'FULL' : '')} />
              <span>
                <strong>{t('entry.notDelivered')}</strong>
                <small>{t('entry.notDeliveredHint')}</small>
              </span>
            </label>
            <FormField
              id="entry-quantity"
              label={t('entry.deliveredQty', { unit: worker.unitName })}
              optional
              hint={worker.dailyQuantity ? t('entry.deliveredQtyHint', { qty: formatQty(worker.dailyQuantity), unit: worker.unitName }) : t('entry.onDemandHint')}
              error={errors.quantity}
            >
              <input id="entry-quantity" type="number" inputMode="decimal" min="0.01" step="0.25" value={values.quantity} onChange={set('quantity')} disabled={values.leave === 'FULL'} placeholder={worker.dailyQuantity ? formatQty(worker.dailyQuantity) : '1'} aria-invalid={!!errors.quantity} />
            </FormField>
          </>
        )}
        {perTask && (
          <FormField id="entry-quantity" label={t('entry.taskCount', { task: worker.taskName })} hint={t('entry.taskCountHint')} error={errors.quantity}>
            <input id="entry-quantity" type="number" inputMode="decimal" min="0.01" step="1" value={values.quantity} onChange={set('quantity')} placeholder="10" aria-invalid={!!errors.quantity} />
          </FormField>
        )}
        {!perUnit && !perTask && (
          <div className="field">
            <span className="field-label">{t('leave.label')}</span>
            <LeaveChoice name="add-leave" value={values.leave} onChange={(v) => setField('leave', v)} />
          </div>
        )}

        <div className="field-pair">
          <FormField id="entry-amount" label={t('entry.moneyTaken')} optional error={errors.amount}>
            <input id="entry-amount" type="number" inputMode="decimal" min="1" step="0.01" value={values.amount} onChange={set('amount')} placeholder="500" aria-invalid={!!errors.amount} />
          </FormField>
          <FormField id="entry-extra" label={t('entry.extraPay')} optional error={errors.extraPay}>
            <input id="entry-extra" type="number" inputMode="decimal" min="1" step="0.01" value={values.extraPay} onChange={set('extraPay')} placeholder="200" aria-invalid={!!errors.extraPay} />
          </FormField>
        </div>
        <p className="field-hint field-hint-tight">{t('entry.amountsHint')}</p>

        <FormField id="entry-reason" label={t('entry.reason')} optional error={errors.reason}>
          <input id="entry-reason" value={values.reason} onChange={set('reason')} maxLength={200} placeholder={t('entry.reasonPlaceholder')} />
        </FormField>

        {count > 1 && <p className="note">{t('entry.willSaveMany', { count })}</p>}
      </form>
    </Modal>
  );
}
