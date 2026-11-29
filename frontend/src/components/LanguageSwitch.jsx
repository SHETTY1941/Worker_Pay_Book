import { Languages } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider.jsx';

/** Two-button switch: English / తెలుగు. */
export default function LanguageSwitch({ compact = false }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={`lang-switch${compact ? ' lang-switch-compact' : ''}`} role="group" aria-label={t('settings.language')}>
      {!compact && <Languages size={17} aria-hidden className="lang-icon" />}
      <button type="button" className={lang === 'en' ? 'is-active' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">
        English
      </button>
      <button type="button" className={lang === 'te' ? 'is-active' : ''} aria-pressed={lang === 'te'} onClick={() => setLang('te')} lang="te">
        తెలుగు
      </button>
    </div>
  );
}
