import { useI18n } from '../i18n/I18nProvider.jsx';

/** All / Work / Home buttons with counts. value: '' | 'WORK' | 'HOME' */
export default function GroupFilter({ value, counts, onChange }) {
  const { t } = useI18n();
  const total = (counts?.WORK || 0) + (counts?.HOME || 0);
  const options = [
    ['', t('group.all'), total],
    ['WORK', t('group.WORK'), counts?.WORK || 0],
    ['HOME', t('group.HOME'), counts?.HOME || 0],
  ];
  return (
    <div className="chip-filter" role="tablist" aria-label={t('group.label')}>
      {options.map(([key, label, n]) => (
        <button key={key || 'all'} type="button" role="tab" aria-selected={value === key} className={value === key ? 'is-active' : ''} onClick={() => onChange(key)}>
          {label} <span className="chip-count">{n}</span>
        </button>
      ))}
    </div>
  );
}
