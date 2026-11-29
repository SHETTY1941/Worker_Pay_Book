import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Mail } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { confirmEmailChange, removeRecoveryEmail, startEmailChange } from '../services/authService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateEmail } from '../utils/validation';
import useCountdown from '../hooks/useCountdown';
import FormField from './FormField.jsx';

/** Add, change or remove the email used to reset a forgotten PIN/password. */
export default function RecoveryEmailSection() {
  const { user, setUser, features } = useAuth();
  const { t, lang } = useI18n();
  const toast = useToast();
  const [mode, setMode] = useState('view'); // view | enter | code | remove
  const [form, setForm] = useState({ email: '', currentSecret: '', code: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useCountdown();
  const current = user?.emailVerified ? user.email : '';
  const unverified = !user?.emailVerified && user?.email ? user.email : '';

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: field === 'code' ? e.target.value.replace(/\D/g, '') : e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined, form: undefined }));
  };
  const open = (next) => {
    setForm({ email: next === 'enter' ? current || unverified : '', currentSecret: '', code: '' });
    setErrors({});
    setMode(next);
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors({ ...fieldErrors, ...(Object.keys(fieldErrors).length ? {} : { form: getErrorMessage(err, t) }) });
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (e) => {
    e?.preventDefault();
    const found = {};
    const emailError = validateEmail(form.email, t);
    if (emailError) found.email = emailError;
    if (!form.currentSecret) found.currentSecret = t('settings.currentRequired');
    setErrors(found);
    if (Object.keys(found).length) return;
    run(async () => {
      const res = await startEmailChange({ email: form.email.trim(), currentSecret: form.currentSecret, lang });
      setWait(res.data.resendAfter || 60);
      setMode('code');
    });
  };

  const verify = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.code)) {
      setErrors({ code: t('forgot.codeFormat') });
      return;
    }
    run(async () => {
      const res = await confirmEmailChange(form.code);
      setUser({ ...user, email: res.data.email, emailVerified: true });
      setMode('view');
      toast.success(t('recovery.saved'));
    });
  };

  const remove = (e) => {
    e.preventDefault();
    if (!form.currentSecret) {
      setErrors({ currentSecret: t('settings.currentRequired') });
      return;
    }
    run(async () => {
      await removeRecoveryEmail(form.currentSecret);
      setUser({ ...user, email: '', emailVerified: false });
      setMode('view');
      toast.success(t('recovery.removed'));
    });
  };

  return (
    <section className="settings-section" id="recovery">
      <h2>
        <Mail size={20} aria-hidden /> {t('recovery.title')}
      </h2>
      {!features.emailRecovery ? (
        <p className="muted">{t('recovery.serverOff')}</p>
      ) : (
        <>
          {current ? (
            <p className="recovery-status ok">
              <CheckCircle2 size={18} aria-hidden /> {t('recovery.current', { email: current })}
            </p>
          ) : unverified ? (
            <p className="recovery-status warn">
              <AlertTriangle size={18} aria-hidden /> {t('recovery.unverified', { email: unverified })}
            </p>
          ) : (
            <p className="recovery-status warn">
              <AlertTriangle size={18} aria-hidden /> {t('recovery.notSet')}
            </p>
          )}

          {mode === 'view' && (
            <div className="button-row">
              <button type="button" className="btn btn-secondary" onClick={() => open('enter')}>
                <Mail size={18} aria-hidden /> {current ? t('recovery.change') : unverified ? t('recovery.verifyNow') : t('recovery.add')}
              </button>
              {current && (
                <button type="button" className="btn btn-ghost btn-ghost-danger" onClick={() => open('remove')}>
                  {t('recovery.remove')}
                </button>
              )}
            </div>
          )}

          {mode === 'enter' && (
            <form className="form-card settings-form" onSubmit={sendCode} noValidate>
              {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
              <FormField id="recovery-email" label={t('forgot.email')} required hint={t('recovery.emailHint')} error={errors.email}>
                <input id="recovery-email" type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set('email')} aria-invalid={!!errors.email} />
              </FormField>
              <FormField id="recovery-current" label={t('settings.current')} required error={errors.currentSecret}>
                <input id="recovery-current" type="password" autoComplete="current-password" value={form.currentSecret} onChange={set('currentSecret')} aria-invalid={!!errors.currentSecret} />
              </FormField>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setMode('view')} disabled={busy}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? t('forgot.sending') : t('forgot.send')}
                </button>
              </div>
            </form>
          )}

          {mode === 'code' && (
            <form className="form-card settings-form" onSubmit={verify} noValidate>
              <p className="note">{t('recovery.codeSent', { email: form.email.trim() })}</p>
              {features.emailPreview && <p className="field-hint dev-hint">{t('forgot.devHint')}</p>}
              {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
              <FormField id="recovery-code" label={t('forgot.code')} required error={errors.code}>
                <input id="recovery-code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={form.code} onChange={set('code')} aria-invalid={!!errors.code} />
              </FormField>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={sendCode} disabled={wait > 0 || busy}>
                  {wait > 0 ? t('forgot.resendIn', { seconds: wait }) : t('forgot.resend')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setMode('view')} disabled={busy}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? t('common.saving') : t('recovery.verify')}
                </button>
              </div>
            </form>
          )}

          {mode === 'remove' && (
            <form className="form-card settings-form" onSubmit={remove} noValidate>
              <p>{t('recovery.removeText')}</p>
              {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
              <FormField id="remove-current" label={t('settings.current')} required error={errors.currentSecret}>
                <input id="remove-current" type="password" autoComplete="current-password" value={form.currentSecret} onChange={set('currentSecret')} aria-invalid={!!errors.currentSecret} />
              </FormField>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setMode('view')} disabled={busy}>
                  {t('common.cancel')}
                </button>
                <button type="submit" className="btn btn-danger" disabled={busy}>
                  {t('recovery.remove')}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
