import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { categoryInfo, categoryName } from '../utils/categories';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function WorkerCard({ worker }) {
  const { t } = useI18n();
  const { icon: Icon } = categoryInfo(worker.category);
  return (
    <Link to={`/workers/${worker._id}`} className={`worker-card group-${(worker.group || 'WORK').toLowerCase()}`}>
      <span className="avatar avatar-icon" aria-hidden>
        <Icon size={22} />
      </span>
      <span className="worker-card-text">
        <span className="worker-card-name">{worker.name}</span>
        <span className="worker-card-meta">
          <span className="category-chip">{categoryName(worker, t)}</span>
          {worker.village && (
            <span className="worker-card-village">
              <MapPin size={14} aria-hidden />
              {worker.village}
            </span>
          )}
        </span>
      </span>
      <ChevronRight className="worker-card-chevron" size={20} aria-hidden />
    </Link>
  );
}
