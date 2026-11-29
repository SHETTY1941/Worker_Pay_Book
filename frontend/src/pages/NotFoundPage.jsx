import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import { EmptyState } from '../components/StateViews.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function NotFoundPage({ what = 'page' }) {
  const { t } = useI18n();
  return (
    <EmptyState
      icon={MapPinOff}
      title={t(`notFound.${what}`)}
      text={what === 'page' ? t('notFound.pageText') : t('notFound.deletedText')}
      action={
        <Link to="/" className="btn btn-primary">
          {t('notFound.goHome')}
        </Link>
      }
    />
  );
}
