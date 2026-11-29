import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { updateProfile } from '../services/authService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import FormField from './FormField.jsx';

const PHONE_RE = /^(?:\+91|91|0)?[6-9]\d{9}$/;

/** Business name (and phone for contractors). */
export default function ProfileSection() {
  const { user, setUser } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const contractor = user?.role === 'CONTRACTOR';
  const [values, setValues] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const changed = values.name.trim() !== (user?.name || '') || (contractor && values.phone.trim() !== (user?.phone || ''));

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!values.name.trim()) found.name = t('signup.nameRequired');
    if (contractor && !PHONE_RE.test(values.phone.replace(/[\s-]/g, ''))) found.phone = t('validation.phone');
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const res = await updateProfile({ name: values.name.trim(), ...(contractor ? { phone: values.phone.trim() } : {}) });
      setUser({ ...user, ...res.data });
      toast.success(t('profile.saved'));
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-section">
      <h2>
        <UserRound size={20} aria-hidden /> {t('profile.title')}
      </h2>
      <form onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <FormField id="profile-name" label={contractor ? t('signup.name') : t('profile.name')} required error={errors.name}>
          <input id="profile-name" value={values.name} maxLength={100} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} />
        </FormField>
        {contractor && (
          <FormField id="profile-phone" label={t('signup.phone')} required hint={t('profile.phoneHint')} error={errors.phone}>
            <input id="profile-phone" type="tel" inputMode="tel" value={values.phone} onChange={(e) => setValues((v) => ({ ...v, phone: e.target.value }))} />
          </FormField>
        )}
        <button type="submit" className="btn btn-secondary" disabled={busy || !changed}>
          {busy ? t('common.saving') : t('common.saveChanges')}
        </button>
      </form>
    </section>
  );
}
