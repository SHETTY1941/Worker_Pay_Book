import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { validateCredentialsForm } from '../utils/validation';
import CredentialFields from '../components/CredentialFields.jsx';
import FormField from '../components/FormField.jsx';

export default function SetupPage() {
  const { createLogin } = useAuth();
  const { t } = useI18n();
  const [values, setValues] = useState({ username: '', credentialType: 'PIN', secret: '', confirm: '', setupCode: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validateCredentialsForm(values, t);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await createLogin({ username: values.username.trim(), credentialType: values.credentialType, secret: values.secret, setupCode: values.setupCode.trim() || undefined });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors({ ...fieldErrors, form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="auth-title">{t('setup.adminTitle')}</h2>
      <p className="page-sub setup-intro">{t('setup.adminIntro')}</p>
      {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
      <CredentialFields values={values} errors={errors} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      <FormField id="setup-code" label={t('setup.code')} optional hint={t('setup.codeHint')} error={errors.setupCode}>
        <input id="setup-code" value={values.setupCode} onChange={(e) => setValues((v) => ({ ...v, setupCode: e.target.value }))} autoComplete="off" />
      </FormField>
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? t('common.saving') : t('setup.createAdmin')}
      </button>
    </form>
  );
}
