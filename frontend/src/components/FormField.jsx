import { useI18n } from '../i18n/I18nProvider.jsx';

/** Label + control + hint/error, with the error linked for screen readers. */
export default function FormField({ id, label, required, optional, hint, error, children }) {
  const { t } = useI18n();
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className="req" aria-hidden> *</span>}
        {optional && <span className="optional"> ({t('common.optional')})</span>}
      </label>
      {children}
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : (
        hint && <p className="field-hint">{hint}</p>
      )}
    </div>
  );
}
