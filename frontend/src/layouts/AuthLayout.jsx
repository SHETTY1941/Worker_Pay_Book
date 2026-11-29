import { HardHat } from 'lucide-react';
import LanguageSwitch from '../components/LanguageSwitch.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

/** Centered card used for sign-in, first-time setup and connection errors. */
export default function AuthLayout({ children }) {
  const { t } = useI18n();
  return (
    <div className="auth-shell">
      <div className="auth-top">
        <LanguageSwitch compact />
      </div>
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden>
            <HardHat size={24} />
          </span>
          <h1>{t('app.name')}</h1>
        </div>
        {children}
      </div>
    </div>
  );
}
