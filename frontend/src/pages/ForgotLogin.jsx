import { useState } from 'react';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { forgotPassword } from '../services/authService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateCredentialsForm, validateEmail } from '../utils/validation';
import useCountdown from '../hooks/useCountdown';
import FormField from '../components/FormField.jsx';
import CredentialFields from '../components/CredentialFields.jsx';

/** Two steps: enter the recovery email -> enter the emailed code and a new PIN/password. */
export default function ForgotLogin({ onBack }) {
  const { resetLogin, features } = useAuth();
  const { t, lang } = useI18n();
  const toast = useToast();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [values, setValues] = useState({ code: '', credentialType: 'PIN', secret: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useCountdown();

  const sendCode = async (e) => {
    e?.preventDefault();
    const emailError = validateEmail(email, t);
    if (emailError) {
      setErrors({ email: emailError });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const res = await forgotPassword(email.trim(), lang);
      setWait(res.data.resendAfter || 60);
      setStep('code');
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    const found = validateCredentialsForm({ ...values, username: '' }, t, { skipUsername: true });
    if (!/^\d{6}$/.test(values.code.trim())) found.code = t('forgot.codeFormat');
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const user = await resetLogin({ email: email.trim(), code: values.code.trim(), credentialType: values.credentialType, secret: values.secret });
      toast.success(t('forgot.done', { name: user.username }));
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <div>
      <button type="button" className="back-link back-button" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden /> {t('forgot.back')}
      </button>
      <h2 className="auth-title">{t('forgot.title')}</h2>

      {step === 'email' ? (
        <form onSubmit={sendCode} noValidate>
          <p className="page-sub setup-intro">{t('forgot.intro')}</p>
          {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
          <FormField id="forgot-email" label={t('forgot.email')} required error={errors.email}>
            <input id="forgot-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />
          </FormField>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? t('forgot.sending') : t('forgot.send')}
          </button>
          <p className="field-hint auth-foot">{t('forgot.noEmailSet')}</p>
        </form>
      ) : (
        <form onSubmit={reset} noValidate>
          <p className="note note-icon">
            <MailCheck size={18} aria-hidden /> {t('forgot.sent', { email: email.trim() })}
          </p>
          {features.emailPreview && <p className="field-hint dev-hint">{t('forgot.devHint')}</p>}
          {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
          <FormField id="reset-code" label={t('forgot.code')} required error={errors.code}>
            <input
              id="reset-code"
              className="code-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={values.code}
              onChange={(e) => setValues((v) => ({ ...v, code: e.target.value.replace(/\D/g, '') }))}
              aria-invalid={!!errors.code}
            />
          </FormField>
          <CredentialFields idPrefix="reset" hideUsername values={values} errors={errors} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? t('common.saving') : t('forgot.reset')}
          </button>
          <div className="resend-row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={sendCode} disabled={wait > 0 || busy}>
              {wait > 0 ? t('forgot.resendIn', { seconds: wait }) : t('forgot.resend')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStep('email'); setErrors({}); }}>
              {t('forgot.changeEmail')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
