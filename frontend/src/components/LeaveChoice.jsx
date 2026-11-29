import { useI18n } from '../i18n/I18nProvider.jsx';

/** None / Half day / Full day. value: '' | 'HALF' | 'FULL' */
export default function LeaveChoice({ name, value, onChange, allowNone = true, disabled = false, compact = false }) {
  const { t } = useI18n();
  const options = [...(allowNone ? [['', t('leave.none')]] : []), ['HALF', t('leave.half')], ['FULL', t('leave.full')]];
  return (
    <div className={`leave-choice${compact ? ' leave-choice-compact' : ''}`} role="radiogroup" aria-label={t('leave.label')}>
      {options.map(([v, label]) => (
        <label key={v || 'none'} className={`${value === v ? 'is-active' : ''}${v ? ' leave' : ''}`}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} disabled={disabled} />
          {label}
        </label>
      ))}
    </div>
  );
}
