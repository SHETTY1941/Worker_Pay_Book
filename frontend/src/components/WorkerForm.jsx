import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateWorkerForm } from '../utils/validation';
import { categoryInfo } from '../utils/categories';
import { useI18n } from '../i18n/I18nProvider.jsx';
import FormField from './FormField.jsx';
import CategoryPicker from './CategoryPicker.jsx';

const EMPTY = {
  name: '',
  village: '',
  phone: '',
  group: 'WORK',
  category: 'LABOUR',
  categoryLabel: '',
  payType: 'MONTHLY',
  monthlySalary: '',
  dailyRate: '',
  unitName: '',
  unitRate: '',
  dailyQuantity: '',
  taskName: '',
  taskRate: '',
};
const PAY_TYPES = ['MONTHLY', 'DAILY', 'PER_UNIT', 'PER_TASK'];

/** Shared by Add Worker and Edit Worker. `onSubmit` receives clean values and returns a promise. */
export default function WorkerForm({ initialValues, submitLabel, busyLabel, onSubmit, onCancel }) {
  const { t } = useI18n();
  const [values, setValues] = useState({ ...EMPTY, ...initialValues });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const isNew = !initialValues?.name;

  const patch = (p) => {
    setValues((v) => ({ ...v, ...p }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(p).map((k) => [k, undefined])) }));
  };
  const set = (field) => (e) => patch({ [field]: e.target.value });

  // Picking a category suggests how that kind of worker is usually paid (new workers only).
  const chooseCategory = (key) => {
    const info = categoryInfo(key);
    const next = { category: key };
    if (isNew) {
      next.payType = info.payType;
      if (info.unitKey && !values.unitName) next.unitName = t(`unit.${info.unitKey}`);
      if (info.dailyQuantity && !values.dailyQuantity) next.dailyQuantity = info.dailyQuantity;
      if (info.taskKey && !values.taskName) next.taskName = t(`task.${info.taskKey}`);
    }
    patch(next);
  };
  const chooseGroup = (g) => {
    if (g === values.group) return;
    patch({ group: g });
    chooseCategory(g === 'HOME' ? 'MAID' : 'LABOUR');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const found = validateWorkerForm(values, t);
    setErrors(found);
    if (Object.keys(found).length) return;

    const payload = {
      name: values.name.trim(),
      village: values.village.trim(),
      phone: values.phone.trim(),
      category: values.category,
      categoryLabel: categoryInfo(values.category).custom ? values.categoryLabel.trim() : '',
      payType: values.payType,
    };
    if (values.payType === 'MONTHLY') payload.monthlySalary = Number(values.monthlySalary);
    if (values.payType === 'DAILY') payload.dailyRate = Number(values.dailyRate);
    if (values.payType === 'PER_UNIT') Object.assign(payload, { unitName: values.unitName.trim(), unitRate: Number(values.unitRate), dailyQuantity: values.dailyQuantity === '' ? 0 : Number(values.dailyQuantity) });
    if (values.payType === 'PER_TASK') Object.assign(payload, { taskName: values.taskName.trim(), taskRate: Number(values.taskRate) });

    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err, t));
      setSaving(false);
    }
  };

  const home = values.group === 'HOME';
  const unit = values.unitName.trim() || t('unit.generic');
  const task = values.taskName.trim() || t('task.generic');

  return (
    <form className="form-card" onSubmit={handleSubmit} noValidate>
      {formError && <p className="form-error" role="alert">{formError}</p>}

      <CategoryPicker group={values.group} category={values.category} onGroup={chooseGroup} onCategory={chooseCategory} />
      {categoryInfo(values.category).custom && (
        <FormField id="categoryLabel" label={t('worker.customKind')} required hint={t('worker.customKindHint')} error={errors.categoryLabel}>
          <input id="categoryLabel" value={values.categoryLabel} onChange={set('categoryLabel')} maxLength={40} aria-invalid={!!errors.categoryLabel} />
        </FormField>
      )}

      <FormField id="name" label={t('worker.name')} required error={errors.name}>
        <input id="name" value={values.name} onChange={set('name')} autoComplete="off" maxLength={100} aria-invalid={!!errors.name} />
      </FormField>

      <FormField id="village" label={home ? t('worker.area') : t('worker.village')} required={!home} optional={home} error={errors.village}>
        <input id="village" value={values.village} onChange={set('village')} autoComplete="off" maxLength={100} aria-invalid={!!errors.village} />
      </FormField>

      <FormField id="phone" label={t('worker.phone')} optional hint={t('worker.phoneHint')} error={errors.phone}>
        <input id="phone" type="tel" inputMode="tel" value={values.phone} onChange={set('phone')} placeholder="9876543210" aria-invalid={!!errors.phone} />
      </FormField>

      <fieldset className="segmented segmented-4">
        <legend>{t('worker.payType')}</legend>
        {PAY_TYPES.map((p) => (
          <label key={p} className={values.payType === p ? 'is-active primary' : ''}>
            <input type="radio" name="payType" value={p} checked={values.payType === p} onChange={set('payType')} />
            {t(`payType.${p}`)}
          </label>
        ))}
      </fieldset>

      {values.payType === 'MONTHLY' && (
        <FormField id="monthlySalary" label={t('worker.monthlySalary')} required hint={t('worker.monthlySalaryHint')} error={errors.monthlySalary}>
          <input id="monthlySalary" type="number" inputMode="decimal" min="1" step="0.01" value={values.monthlySalary} onChange={set('monthlySalary')} placeholder={home ? '4000' : '15000'} aria-invalid={!!errors.monthlySalary} />
        </FormField>
      )}
      {values.payType === 'DAILY' && (
        <FormField id="dailyRate" label={t('worker.dailyRate')} required hint={t('worker.dailyRateHint')} error={errors.dailyRate}>
          <input id="dailyRate" type="number" inputMode="decimal" min="1" step="0.01" value={values.dailyRate} onChange={set('dailyRate')} placeholder="600" aria-invalid={!!errors.dailyRate} />
        </FormField>
      )}
      {values.payType === 'PER_UNIT' && (
        <div className="field-trio">
          <FormField id="unitName" label={t('worker.unitName')} required hint={t('worker.unitNameHint')} error={errors.unitName}>
            <input id="unitName" value={values.unitName} onChange={set('unitName')} maxLength={20} placeholder={t('unit.litre')} aria-invalid={!!errors.unitName} />
          </FormField>
          <FormField id="unitRate" label={t('worker.unitRate', { unit })} required error={errors.unitRate}>
            <input id="unitRate" type="number" inputMode="decimal" min="0.01" step="0.01" value={values.unitRate} onChange={set('unitRate')} placeholder="60" aria-invalid={!!errors.unitRate} />
          </FormField>
          <FormField id="dailyQuantity" label={t('worker.dailyQuantity', { unit })} hint={t('worker.dailyQuantityHint')} error={errors.dailyQuantity}>
            <input id="dailyQuantity" type="number" inputMode="decimal" min="0" step="0.25" value={values.dailyQuantity} onChange={set('dailyQuantity')} placeholder="1.5" aria-invalid={!!errors.dailyQuantity} />
          </FormField>
        </div>
      )}
      {values.payType === 'PER_TASK' && (
        <div className="field-pair">
          <FormField id="taskName" label={t('worker.taskName')} required hint={t('worker.taskNameHint')} error={errors.taskName}>
            <input id="taskName" value={values.taskName} onChange={set('taskName')} maxLength={30} placeholder={t('task.clothes')} aria-invalid={!!errors.taskName} />
          </FormField>
          <FormField id="taskRate" label={t('worker.taskRate', { task })} required error={errors.taskRate}>
            <input id="taskRate" type="number" inputMode="decimal" min="0.01" step="0.01" value={values.taskRate} onChange={set('taskRate')} placeholder="10" aria-invalid={!!errors.taskRate} />
          </FormField>
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? busyLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
