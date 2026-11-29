import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Clock } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateCredentialsForm } from '../utils/validation';
import FormField from '../components/FormField.jsx';
import CredentialFields from '../components/CredentialFields.jsx';

const PHONE_RE = /^(?:\+91|91|0)?[6-9]\d{9}$/;

/** After Google confirms who someone is, collect what Google does not provide. */
export default function GoogleSignupPage({ start, onBack }) {
  const { completeGoogleSignup } = useAuth();
  const { t } = useI18n();
  const [values, setValues] = useState({ name: start?.profile?.name || '', phone: '', username: '', credentialType: 'PIN', secret: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);

  const onChange = (patch) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])), form: undefined }));
  };
  const set = (field) => (e) => onChange({ [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const found = validateCredentialsForm(values, t);
    if (!values.name.trim()) found.name = t('signup.nameRequired');
    if (!PHONE_RE.test(values.phone.replace(/[\s-]/g, ''))) found.phone = t('validation.phone');
    if (/^\d+$/.test(values.username.trim())) found.username = t('signup.usernameDigits');
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const status = await completeGoogleSignup({
        signupTicket: start.signupTicket,
        name: values.name.trim(),
        phone: values.phone.trim(),
        username: values.username.trim(),
        credentialType: values.credentialType,
        secret: values.secret,
      });
      if (status === 'PENDING') setPending(true);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <div className="pending-box">
        <span className="pending-icon" aria-hidden>
          <Clock size={28} />
        </span>
        <h2 className="auth-title">{t('signup.sentTitle')}</h2>
        <p>{t('google.pendingText')}</p>
        <button type="button" className="btn btn-primary btn-block" onClick={onBack}>
          {t('signup.toSignIn')}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <button type="button" className="back-link back-button" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden /> {t('forgot.back')}
      </button>
      <h2 className="auth-title">{t('google.finishTitle')}</h2>
      <p className="google-verified">
        <BadgeCheck size={18} aria-hidden /> {t('google.verifiedAs', { email: start?.profile?.email || '' })}
      </p>
      {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
      <FormField id="gs-name" label={t('signup.name')} required error={errors.name}>
        <input id="gs-name" value={values.name} maxLength={100} onChange={set('name')} aria-invalid={!!errors.name} />
      </FormField>
      <FormField id="gs-phone" label={t('signup.phone')} required hint={t('signup.phoneHint')} error={errors.phone}>
        <input id="gs-phone" type="tel" inputMode="tel" value={values.phone} onChange={set('phone')} placeholder="9876543210" aria-invalid={!!errors.phone} />
      </FormField>
      <CredentialFields idPrefix="gs" values={values} errors={errors} onChange={onChange} />
      <p className="field-hint field-hint-tight">{t('google.backupPinHint')}</p>
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? t('common.saving') : t('signup.submit')}
      </button>
    </form>
  );
}
