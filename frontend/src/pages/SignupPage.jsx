import { useState } from 'react';
import { ArrowLeft, Clock } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateCredentialsForm, validateEmail } from '../utils/validation';
import FormField from '../components/FormField.jsx';
import CredentialFields from '../components/CredentialFields.jsx';

const PHONE_RE = /^(?:\+91|91|0)?[6-9]\d{9}$/;

/** Contractor sign-up. Shared with the admin's "Add contractor" form through ContractorFields. */
export function ContractorFields({ values, errors, onChange, idPrefix = 'su' }) {
  const { t } = useI18n();
  const set = (field) => (e) => onChange({ [field]: e.target.value });
  return (
    <>
      <FormField id={`${idPrefix}-name`} label={t('signup.name')} required hint={t('signup.nameHint')} error={errors.name}>
        <input id={`${idPrefix}-name`} value={values.name} onChange={set('name')} autoComplete="organization" maxLength={100} aria-invalid={!!errors.name} />
      </FormField>
      <FormField id={`${idPrefix}-phone`} label={t('signup.phone')} required hint={t('signup.phoneHint')} error={errors.phone}>
        <input id={`${idPrefix}-phone`} type="tel" inputMode="tel" value={values.phone} onChange={set('phone')} autoComplete="tel" placeholder="9876543210" aria-invalid={!!errors.phone} />
      </FormField>
      <FormField id={`${idPrefix}-email`} label={t('forgot.email')} optional hint={t('signup.emailHint')} error={errors.email}>
        <input id={`${idPrefix}-email`} type="email" inputMode="email" value={values.email} onChange={set('email')} autoComplete="email" aria-invalid={!!errors.email} />
      </FormField>
      <CredentialFields idPrefix={idPrefix} values={values} errors={errors} onChange={onChange} />
    </>
  );
}

export function validateContractorForm(values, t) {
  const found = validateCredentialsForm(values, t);
  if (!values.name.trim()) found.name = t('signup.nameRequired');
  if (!PHONE_RE.test(values.phone.replace(/[\s-]/g, ''))) found.phone = t('validation.phone');
  if (/^\d+$/.test(values.username.trim())) found.username = t('signup.usernameDigits');
  if (values.email.trim()) {
    const e = validateEmail(values.email, t);
    if (e) found.email = e;
  }
  return found;
}

export const emptyContractor = () => ({ name: '', phone: '', email: '', username: '', credentialType: 'PIN', secret: '', confirm: '' });

export const contractorPayload = (v) => ({
  name: v.name.trim(),
  phone: v.phone.trim(),
  email: v.email.trim() || undefined,
  username: v.username.trim(),
  credentialType: v.credentialType,
  secret: v.secret,
});

export default function SignupPage({ onBack }) {
  const { signUp } = useAuth();
  const { t } = useI18n();
  const [values, setValues] = useState(emptyContractor);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);

  const onChange = (patch) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])), form: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validateContractorForm(values, t);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const status = await signUp(contractorPayload(values));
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
        <p>{t('signup.sentText', { name: values.name.trim() })}</p>
        <button type="button" className="btn btn-primary btn-block" onClick={onBack}>
          {t('signup.toSignIn')}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <button type="button" className="back-link back-button" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden /> {t('forgot.back')}
      </button>
      <h2 className="auth-title">{t('signup.title')}</h2>
      {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
      <ContractorFields values={values} errors={errors} onChange={onChange} />
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? t('common.saving') : t('signup.submit')}
      </button>
    </form>
  );
}
