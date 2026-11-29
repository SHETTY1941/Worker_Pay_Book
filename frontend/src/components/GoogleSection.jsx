import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { googleLink, googleUnlink } from '../services/authService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import GoogleButton from './GoogleButton.jsx';
import FormField from './FormField.jsx';

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Connect or disconnect "Sign in with Google" for the signed-in account. */
export default function GoogleSection() {
  const { user, setUser, features } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [removing, setRemoving] = useState(false);
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (!features.googleClientId) return null;

  const link = async (credential) => {
    try {
      const res = await googleLink(credential);
      setUser({ ...user, ...res.data });
      toast.success(t('google.connected'));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  const unlink = async (e) => {
    e.preventDefault();
    if (!secret) {
      setErrors({ currentSecret: t('settings.currentRequired') });
      return;
    }
    setBusy(true);
    try {
      const res = await googleUnlink(secret);
      setUser({ ...user, ...res.data });
      setRemoving(false);
      setSecret('');
      toast.success(t('google.disconnected'));
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-section">
      <h2>
        <GoogleLogo /> {t('google.title')}
      </h2>
      {user?.googleLinked ? (
        <>
          <p className="recovery-status ok">
            <CheckCircle2 size={18} aria-hidden /> {t('google.linkedAs', { email: user.googleEmail })}
          </p>
          {!removing ? (
            <button type="button" className="btn btn-ghost btn-ghost-danger" onClick={() => setRemoving(true)}>
              {t('google.disconnect')}
            </button>
          ) : (
            <form className="form-card settings-form" onSubmit={unlink} noValidate>
              <p>{t('google.disconnectText')}</p>
              {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
              <FormField id="google-current" label={t('settings.current')} required error={errors.currentSecret}>
                <input id="google-current" type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
              </FormField>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setRemoving(false)} disabled={busy}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn btn-danger" disabled={busy}>
                  {t('google.disconnect')}
                </button>
              </div>
            </form>
          )}
        </>
      ) : (
        <>
          <p className="muted">{t('google.connectText')}</p>
          <GoogleButton text="continue_with" onCredential={link} />
        </>
      )}
    </section>
  );
}
