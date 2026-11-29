import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Archive, Mail, Plus, Search, SearchX, Users, X } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import useApi from '../hooks/useApi';
import { getWorkers } from '../services/workerService';
import { getErrorMessage } from '../services/api';
import { useI18n } from '../i18n/I18nProvider.jsx';
import WorkerCard from '../components/WorkerCard.jsx';
import GroupFilter from '../components/GroupFilter.jsx';
import { categoryName } from '../utils/categories';
import { ErrorState, EmptyState } from '../components/StateViews.jsx';
import { SkeletonCards } from '../components/Skeleton.jsx';

export default function DashboardPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const status = params.get('show') === 'inactive' ? 'INACTIVE' : 'ACTIVE';
  const group = ['WORK', 'HOME'].includes(params.get('group')) ? params.get('group') : '';
  const { data: workers, meta, loading, error, reload } = useApi(() => getWorkers(status, group), [status, group]);
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  const [query, setQuery] = useState('');
  const { user, features } = useAuth();
  const [hideEmailTip, setHideEmailTip] = useState(() => {
    try {
      return localStorage.getItem('cwm_hide_email_tip') === '1';
    } catch {
      return false;
    }
  });
  const showEmailTip = features.emailRecovery && user && !user.emailVerified && !hideEmailTip;
  const dismissEmailTip = () => {
    setHideEmailTip(true);
    try {
      localStorage.setItem('cwm_hide_email_tip', '1');
    } catch {
      /* ignore */
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!workers || !q) return workers || [];
    return workers.filter((w) => w.name.toLowerCase().includes(q) || (w.village || '').toLowerCase().includes(q) || categoryName(w, t).toLowerCase().includes(q));
  }, [workers, query, t]);

  const counts = meta?.counts || { active: 0, inactive: 0, groups: { WORK: 0, HOME: 0 } };
  const showTabs = counts.inactive > 0 || status === 'INACTIVE';

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('dashboard.title')}</h1>
          {meta && <p className="page-sub">{t('dashboard.count', { count: counts.active })}</p>}
        </div>
        <Link to={group === 'HOME' ? '/workers/new?group=HOME' : '/workers/new'} className="btn btn-primary">
          <Plus size={18} aria-hidden /> {t('dashboard.add')}
        </Link>
      </div>

      {showEmailTip && (
        <div className="banner banner-info">
          <Mail size={18} aria-hidden />
          <span>{t('recovery.tip')}</span>
          <Link to="/settings#recovery" className="btn btn-secondary btn-sm">
            {t('recovery.add')}
          </Link>
          <button type="button" className="icon-btn" onClick={dismissEmailTip} aria-label={t('common.dismiss')}>
            <X size={18} />
          </button>
        </div>
      )}

      {showTabs && (
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={status === 'ACTIVE'} className={status === 'ACTIVE' ? 'is-active' : ''} onClick={() => setParam('show', '')}>
            {t('dashboard.active')} <span className="tab-count">{counts.active}</span>
          </button>
          <button type="button" role="tab" aria-selected={status === 'INACTIVE'} className={status === 'INACTIVE' ? 'is-active' : ''} onClick={() => setParam('show', 'inactive')}>
            {t('dashboard.inactive')} <span className="tab-count">{counts.inactive}</span>
          </button>
        </div>
      )}

      {meta && counts.groups && (counts.groups.WORK > 0 || counts.groups.HOME > 0 || group) && (
        <GroupFilter value={group} counts={counts.groups} onChange={(g) => setParam('group', g)} />
      )}

      {loading && !workers && <SkeletonCards />}
      {error && <ErrorState message={getErrorMessage(error, t)} onRetry={reload} />}

      {workers && workers.length === 0 && (
        status === 'INACTIVE' ? (
          <EmptyState icon={Archive} title={t('dashboard.noInactive')} />
        ) : (
          <EmptyState
            icon={Users}
            title={t('dashboard.emptyTitle')}
            text={t('dashboard.emptyText')}
            action={
              <Link to="/workers/new" className="btn btn-primary">
                <Plus size={18} aria-hidden /> {t('dashboard.add')}
              </Link>
            }
          />
        )
      )}

      {workers && workers.length > 0 && (
        <>
          <div className="search-box">
            <Search size={18} aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('dashboard.search')} aria-label={t('dashboard.search')} />
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon={SearchX} title={t('dashboard.noMatch', { query: query.trim() })} text={t('dashboard.noMatchText')} />
          ) : (
            <div className={`worker-grid${status === 'INACTIVE' ? ' is-inactive' : ''}`}>
              {filtered.map((w) => (
                <WorkerCard key={w._id} worker={w} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
