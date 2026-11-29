import { CATEGORIES } from '../utils/categories';
import { useI18n } from '../i18n/I18nProvider.jsx';

/** Work / Home switch plus a grid of categories with icons. */
export default function CategoryPicker({ group, category, onGroup, onCategory }) {
  const { t } = useI18n();
  const list = CATEGORIES.filter((c) => c.group === group);
  return (
    <div className="field">
      <span className="field-label">{t('worker.kind')}</span>
      <div className="group-switch" role="radiogroup" aria-label={t('group.label')}>
        {['WORK', 'HOME'].map((g) => (
          <label key={g} className={group === g ? 'is-active' : ''}>
            <input type="radio" name="worker-group" value={g} checked={group === g} onChange={() => onGroup(g)} />
            {t(`group.${g}`)}
          </label>
        ))}
      </div>
      <div className="category-grid" role="radiogroup" aria-label={t('worker.kind')}>
        {list.map(({ key, icon: Icon }) => (
          <label key={key} className={`category-option${category === key ? ' is-active' : ''}`}>
            <input type="radio" name="worker-category" value={key} checked={category === key} onChange={() => onCategory(key)} />
            <Icon size={22} aria-hidden />
            <span>{t(`category.${key}`)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
