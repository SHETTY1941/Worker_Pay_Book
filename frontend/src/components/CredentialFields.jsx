import FormField from './FormField.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

/** Username + choose PIN or password + enter twice. Used by setup and settings. */
export default function CredentialFields({ values, errors, onChange, idPrefix = 'cred', hideUsername = false }) {
  const { t } = useI18n();
  const pin = values.credentialType === 'PIN';
  const set = (field) => (e) => onChange({ [field]: e.target.value });

  return (
    <>
      {!hideUsername && (
        <FormField id={`${idPrefix}-username`} label={t('auth.username')} required hint={t('setup.usernameHint')} error={errors.username}>
          <input id={`${idPrefix}-username`} value={values.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={!!errors.username} />
        </FormField>
      )}

      <fieldset className="segmented">
        <legend>{t('setup.signInWith')}</legend>
        <label className={pin ? 'is-active primary' : ''}>
          <input type="radio" name={`${idPrefix}-type`} value="PIN" checked={pin} onChange={() => onChange({ credentialType: 'PIN', secret: '', confirm: '' })} />
          {t('setup.pin')}
        </label>
        <label className={!pin ? 'is-active primary' : ''}>
          <input type="radio" name={`${idPrefix}-type`} value="PASSWORD" checked={!pin} onChange={() => onChange({ credentialType: 'PASSWORD', secret: '', confirm: '' })} />
          {t('setup.password')}
        </label>
      </fieldset>

      <FormField id={`${idPrefix}-secret`} label={pin ? t('setup.newPin') : t('setup.newPassword')} required hint={pin ? t('setup.pinHint') : t('setup.passwordHint')} error={errors.secret}>
        <input
          id={`${idPrefix}-secret`}
          type="password"
          inputMode={pin ? 'numeric' : undefined}
          maxLength={pin ? 6 : 128}
          value={values.secret}
          onChange={set('secret')}
          autoComplete="new-password"
          aria-invalid={!!errors.secret}
        />
      </FormField>
      <FormField id={`${idPrefix}-confirm`} label={t('setup.confirm')} required error={errors.confirm}>
        <input
          id={`${idPrefix}-confirm`}
          type="password"
          inputMode={pin ? 'numeric' : undefined}
          maxLength={pin ? 6 : 128}
          value={values.confirm}
          onChange={set('confirm')}
          autoComplete="new-password"
          aria-invalid={!!errors.confirm}
        />
      </FormField>
    </>
  );
}
