import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CalendarCheck, Download, KeyRound, Languages, LogOut, MonitorSmartphone } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import usePreferences from '../hooks/usePreferences';
import { changeCredentials, logoutOthers } from '../services/authService';
import { downloadExcel } from '../services/exportService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateCredentialsForm } from '../utils/validation';
import { useToast } from '../components/ToastProvider.jsx';
import LanguageSwitch from '../components/LanguageSwitch.jsx';
import CredentialFields from '../components/CredentialFields.jsx';
import FormField from '../components/FormField.jsx';
import RecoveryEmailSection from '../components/RecoveryEmailSection.jsx';
import ProfileSection from '../components/ProfileSection.jsx';
import SignupModeSection from '../components/SignupModeSection.jsx';
import GoogleSection from '../components/GoogleSection.jsx';
import DeleteAccountSection from '../components/DeleteAccountSection.jsx';

function Section({ icon: Icon, title, children }) {
  return (
    <section className="settings-section">
      <h2>
        <Icon size={20} aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const { user, signOut, setUser } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [prefs, updatePrefs] = usePreferences();
  const [exporting, setExporting] = useState(false);
  const [editingLogin, setEditingLogin] = useState(false);
  const [cred, setCred] = useState(null);
  const [credErrors, setCredErrors] = useState({});
  const [savingCred, setSavingCred] = useState(false);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const name = await downloadExcel();
      toast.success(t('settings.exported', { name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setExporting(false);
    }
  };

  const openLoginForm = () => {
    setCred({ currentSecret: '', username: user?.username || '', credentialType: user?.credentialType || 'PIN', secret: '', confirm: '' });
    setCredErrors({});
    setEditingLogin(true);
  };

  const handleChangeLogin = async (e) => {
    e.preventDefault();
    const found = validateCredentialsForm(cred, t);
    if (!cred.currentSecret) found.currentSecret = t('settings.currentRequired');
    setCredErrors(found);
    if (Object.keys(found).length) return;
    setSavingCred(true);
    try {
      const res = await changeCredentials({ currentSecret: cred.currentSecret, username: cred.username.trim(), credentialType: cred.credentialType, secret: cred.secret });
      setUser(res.data);
      setEditingLogin(false);
      toast.success(t('settings.loginChanged'));
    } catch (err) {
      setCredErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
    } finally {
      setSavingCred(false);
    }
  };

  const handleLogoutOthers = async () => {
    try {
      const res = await logoutOthers();
      toast.success(t('settings.othersSignedOut', { count: res.data.signedOut }));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  return (
    <div className="narrow">
      <h1>{t('settings.title')}</h1>

      <Section icon={Languages} title={t('settings.language')}>
        <p className="muted">{t('settings.languageText')}</p>
        <LanguageSwitch />
      </Section>

      <ProfileSection />

      {user?.role === 'ADMIN' && <SignupModeSection />}

      {user?.role === 'CONTRACTOR' && (
      <Section icon={CalendarCheck} title={t('settings.attendance')}>
        <label className="switch-row">
          <span>
            <strong>{t('settings.attendanceToggle')}</strong>
            <small>{t('settings.attendanceText')}</small>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={prefs.attendanceEnabled} onChange={(e) => updatePrefs({ attendanceEnabled: e.target.checked })} />
        </label>
      </Section>
      )}

      {user?.role === 'CONTRACTOR' && (
      <Section icon={Download} title={t('settings.export')}>
        <p className="muted">{t('settings.exportText')}</p>
        <button type="button" className="btn btn-secondary" onClick={handleExport} disabled={exporting}>
          <Download size={18} aria-hidden /> {exporting ? t('settings.exporting') : t('settings.exportButton')}
        </button>
      </Section>
      )}

      <GoogleSection />

      <RecoveryEmailSection />

      <Section icon={KeyRound} title={t('settings.login')}>
        <p>
          {t('settings.signedInAs', { name: user?.username || '' })}{' '}
          <span className="muted">({user?.credentialType === 'PIN' ? t('setup.pin') : t('setup.password')})</span>
        </p>
        {!editingLogin ? (
          <button type="button" className="btn btn-secondary" onClick={openLoginForm}>
            <KeyRound size={18} aria-hidden /> {t('settings.changeLogin')}
          </button>
        ) : (
          <form className="form-card settings-form" onSubmit={handleChangeLogin} noValidate>
            {credErrors.form && <p className="form-error" role="alert">{credErrors.form}</p>}
            <FormField id="current-secret" label={t('settings.current')} required error={credErrors.currentSecret}>
              <input id="current-secret" type="password" value={cred.currentSecret} onChange={(e) => setCred((c) => ({ ...c, currentSecret: e.target.value }))} autoComplete="current-password" />
            </FormField>
            <CredentialFields idPrefix="change" values={cred} errors={credErrors} onChange={(patch) => setCred((c) => ({ ...c, ...patch }))} />
            <p className="field-hint">{t('settings.changeHint')}</p>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEditingLogin(false)} disabled={savingCred}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingCred}>
                {savingCred ? t('common.saving') : t('common.saveChanges')}
              </button>
            </div>
          </form>
        )}
      </Section>

      <Section icon={MonitorSmartphone} title={t('settings.devices')}>
        <p className="muted">{t('settings.devicesText')}</p>
        <div className="button-row">
          <button type="button" className="btn btn-secondary" onClick={handleLogoutOthers}>
            {t('settings.signOutOthers')}
          </button>
          <button type="button" className="btn btn-ghost btn-ghost-danger" onClick={signOut}>
            <LogOut size={18} aria-hidden /> {t('settings.signOut')}
          </button>
        </div>
      </Section>

      <DeleteAccountSection />
    </div>
  );
}
