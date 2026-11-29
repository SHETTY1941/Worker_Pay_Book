import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { deleteContractor } from '../services/adminService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import Modal from './Modal.jsx';
import FormField from './FormField.jsx';

/** Admin: permanently delete a contractor who has used the app (type their username + own password). */
export default function DeleteContractorModal({ contractor, onClose, onDeleted }) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const ready = username.trim().toLowerCase() === contractor.username.toLowerCase() && secret.length > 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setErrors({});
    try {
      await deleteContractor(contractor.id, { confirmUsername: username.trim(), currentSecret: secret });
      onDeleted(contractor);
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t('adminDelete.title', { name: contractor.name })}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" form="delete-contractor-form" className="btn btn-danger" disabled={!ready || busy}>
            {busy ? t('deleteAccount.deleting') : t('adminDelete.button')}
          </button>
        </>
      }
    >
      <form id="delete-contractor-form" onSubmit={submit} noValidate>
        <div className="danger-note" role="note">
          <AlertTriangle size={20} aria-hidden />
          <div>
            <strong>{t('deleteAccount.cannotUndo')}</strong>
            <ul>
              <li>{t('adminDelete.what1', { count: contractor.workers || 0 })}</li>
              <li>{t('adminDelete.what2')}</li>
              <li>{t('adminDelete.what3')}</li>
            </ul>
          </div>
        </div>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <FormField id="delete-username" label={t('adminDelete.typeUsername', { username: contractor.username })} required error={errors.confirmUsername}>
          <input id="delete-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" spellCheck={false} placeholder={contractor.username} />
        </FormField>
        <FormField id="delete-admin-secret" label={t('adminDelete.yourSecret')} required error={errors.currentSecret}>
          <input id="delete-admin-secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="current-password" />
        </FormField>
      </form>
    </Modal>
  );
}
