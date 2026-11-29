import { AlertCircle, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider.jsx';

export function Loader({ label }) {
  const { t } = useI18n();
  return (
    <div className="state-view" role="status">
      <Loader2 className="spin" size={28} aria-hidden />
      <p>{label || t('common.loading')}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  const { t } = useI18n();
  return (
    <div className="state-view state-error" role="alert">
      <AlertCircle size={28} aria-hidden />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {t('common.tryAgain')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <span className="empty-icon" aria-hidden>
          <Icon size={30} />
        </span>
      )}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}
