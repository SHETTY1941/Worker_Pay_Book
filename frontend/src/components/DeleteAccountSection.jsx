import { useState } from 'react';
import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { downloadExcel } from '../services/exportService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import Modal from './Modal.jsx';
import FormField from './FormField.jsx';

const WORD = 'DELETE';

/** Settings: permanently delete your own account (and, for contractors, all their data). */
export default function DeleteAccountSection() {
  const { user, deleteAccount } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const isAdmin = user?.role === 'ADMIN';
  const ready = confirm.trim().toUpperCase() === WORD && secret.length > 0;

  const close = () => {
    if (busy) return;
    setOpen(false);
    setConfirm('');
    setSecret('');
    setErrors({});
  };

  const exportFirst = async () => {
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

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setErrors({});
    try {
      await deleteAccount({ confirm: confirm.trim(), currentSecret: secret });
      toast.success(t('deleteAccount.done'));
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <section className="settings-section danger-zone" id="delete-account">
      <h2>
        <Trash2 size={20} aria-hidden /> {t('deleteAccount.title')}
      </h2>
      <p className="muted">{isAdmin ? t('deleteAccount.adminText') : t('deleteAccount.text')}</p>
      <button type="button" className="btn btn-danger-outline" onClick={() => setOpen(true)}>
        <Trash2 size={18} aria-hidden /> {t('deleteAccount.button')}
      </button>

      <Modal
        open={open}
        title={t('deleteAccount.title')}
        onClose={close}
        busy={busy}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="delete-account-form" className="btn btn-danger" disabled={!ready || busy}>
              {busy ? t('deleteAccount.deleting') : t('deleteAccount.confirmButton')}
            </button>
          </>
        }
      >
        <form id="delete-account-form" onSubmit={submit} noValidate>
          <div className="danger-note" role="note">
            <AlertTriangle size={20} aria-hidden />
            <div>
              <strong>{t('deleteAccount.cannotUndo')}</strong>
              <ul>
                {isAdmin ? (
                  <>
                    <li>{t('deleteAccount.adminWhat1')}</li>
                    <li>{t('deleteAccount.adminWhat2')}</li>
                    <li>{t('deleteAccount.adminWhat3')}</li>
                  </>
                ) : (
                  <>
                    <li>{t('deleteAccount.what1')}</li>
                    <li>{t('deleteAccount.what2')}</li>
                    <li>{t('deleteAccount.what3')}</li>
                  </>
                )}
              </ul>
            </div>
          </div>

          {!isAdmin && (
            <div className="export-first">
              <p>{t('deleteAccount.exportFirst')}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={exportFirst} disabled={exporting || busy}>
                <Download size={16} aria-hidden /> {exporting ? t('settings.exporting') : t('settings.exportButton')}
              </button>
            </div>
          )}

          {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
          <FormField id="delete-confirm" label={t('deleteAccount.typeWord', { word: WORD })} required error={errors.confirm}>
            <input id="delete-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={WORD} />
          </FormField>
          <FormField id="delete-secret" label={t('deleteAccount.yourSecret')} required error={errors.currentSecret}>
            <input id="delete-secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="current-password" />
          </FormField>
        </form>
      </Modal>
    </section>
  );
}
