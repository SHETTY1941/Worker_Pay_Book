import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function Pagination({ page, totalPages, total, onChange }) {
  const { t } = useI18n();
  if (totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label={t('pagination.label')}>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft size={16} aria-hidden /> {t('pagination.newer')}
      </button>
      <span>
        {t('pagination.page', { page, totalPages })} <span className="muted">({t('pagination.records', { total })})</span>
      </span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
        {t('pagination.older')} <ChevronRight size={16} aria-hidden />
      </button>
    </nav>
  );
}
