import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { getAdminSettings, updateAdminSettings } from '../services/adminService';
import { getErrorMessage } from '../services/api';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './ToastProvider.jsx';

const MODES = ['APPROVAL', 'OPEN', 'ADMIN_ONLY'];

/** Admin only: how new contractors get an account. */
export default function SignupModeSection() {
  const { t } = useI18n();
  const toast = useToast();
  const [mode, setMode] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getAdminSettings()
      .then((res) => {
        setMode(res.data.signupMode);
        setSaved(res.data.signupMode);
      })
      .catch((err) => toast.error(getErrorMessage(err, t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      await updateAdminSettings({ signupMode: mode });
      setSaved(mode);
      toast.success(t('signupMode.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-section">
      <h2>
        <UserPlus size={20} aria-hidden /> {t('signupMode.title')}
      </h2>
      {mode && (
        <>
          <div className="mode-options" role="radiogroup" aria-label={t('signupMode.title')}>
            {MODES.map((m) => (
              <label key={m} className={`mode-option${mode === m ? ' is-active' : ''}`}>
                <input type="radio" name="signupMode" value={m} checked={mode === m} onChange={() => setMode(m)} />
                <span>
                  <strong>{t(`signupMode.${m}`)}</strong>
                  <small>{t(`signupMode.${m}.text`)}</small>
                </span>
              </label>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || mode === saved}>
            {busy ? t('common.saving') : t('common.saveChanges')}
          </button>
        </>
      )}
    </section>
  );
}
