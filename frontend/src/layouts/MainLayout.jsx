import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Building2, CalendarCheck, HardHat, Settings, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import LanguageSwitch from '../components/LanguageSwitch.jsx';
import usePreferences from '../hooks/usePreferences';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function MainLayout() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const [prefs] = usePreferences();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  const links = isAdmin
    ? [
        { to: '/', label: t('nav.contractors'), icon: Building2, end: true },
        { to: '/settings', label: t('nav.settings'), icon: Settings },
      ]
    : [
        { to: '/', label: t('nav.workers'), icon: Users, end: true },
        ...(prefs.attendanceEnabled ? [{ to: '/today', label: t('nav.today'), icon: CalendarCheck }] : []),
        { to: '/settings', label: t('nav.settings'), icon: Settings },
      ];
  const workersActive = pathname === '/' || pathname.startsWith('/workers') || pathname.startsWith('/calculations') || pathname.startsWith('/contractors');

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="container topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              <HardHat size={22} />
            </span>
            <span className="brand-name">
              {t('app.name')}
              <small>{isAdmin ? t('nav.adminBadge') : user?.name || t('app.tagline')}</small>
            </span>
          </Link>
          <nav className="topnav" aria-label={t('nav.label')}>
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `topnav-link${isActive || (to === '/' && workersActive) ? ' is-active' : ''}`}>
                <Icon size={18} aria-hidden /> {label}
              </NavLink>
            ))}
            <LanguageSwitch compact />
          </nav>
        </div>
      </header>
      <main className="container page">
        <ErrorBoundary key={pathname} message={t('error.pageCrashed')} reloadLabel={t('common.reload')}>
          <div className="page-enter">
            <Outlet />
          </div>
        </ErrorBoundary>
      </main>
      <nav className="bottomnav no-print" aria-label={t('nav.label')}>
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `bottomnav-link${isActive || (to === '/' && workersActive) ? ' is-active' : ''}`}>
            <Icon size={22} aria-hidden />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
