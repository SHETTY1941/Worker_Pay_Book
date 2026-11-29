import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BackLink from '../components/BackLink.jsx';
import { createContractor } from '../services/adminService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { ContractorFields, contractorPayload, emptyContractor, validateContractorForm } from './SignupPage.jsx';

export default function AddContractorPage() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [values, setValues] = useState(emptyContractor);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const onChange = (patch) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])), form: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validateContractorForm(values, t);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await createContractor(contractorPayload(values));
      toast.success(t('admin.created', { name: values.name.trim() }));
      navigate('/?tab=ACTIVE');
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <div className="narrow">
      <BackLink to="/">{t('admin.title')}</BackLink>
      <h1>{t('admin.add')}</h1>
      <p className="page-sub">{t('admin.addNote')}</p>
      <form className="form-card" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <ContractorFields idPrefix="ac" values={values} errors={errors} onChange={onChange} />
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/')} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? t('common.saving') : t('admin.createAccount')}
          </button>
        </div>
      </form>
    </div>
  );
}
