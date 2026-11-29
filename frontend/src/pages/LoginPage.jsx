import { useState } from 'react';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { getErrorMessage } from '../services/api';
import FormField from '../components/FormField.jsx';
import ForgotLogin from './ForgotLogin.jsx';
import SignupPage from './SignupPage.jsx';
import GoogleSignupPage from './GoogleSignupPage.jsx';
import GoogleButton from '../components/GoogleButton.jsx';

export default function LoginPage() {
  const { signIn, signInWithGoogle, features } = useAuth();
  const { t } = useI18n();
  const [view, setView] = useState('login'); // login | forgot | signup | googleSignup
  const [googleStart, setGoogleStart] = useState(null);
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !secret) {
      setError(t('auth.enterBoth'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await signIn(identifier.trim(), secret);
    } catch (err) {
      setError(getErrorMessage(err, t));
      setBusy(false);
    }
  };

  const handleGoogle = async (credential) => {
    setError('');
    try {
      const result = await signInWithGoogle(credential);
      if (result.needsSignup) {
        setGoogleStart(result);
        setView('googleSignup');
      }
    } catch (err) {
      setError(getErrorMessage(err, t));
    }
  };

  if (view === 'forgot') return <ForgotLogin onBack={() => setView('login')} />;
  if (view === 'googleSignup') return <GoogleSignupPage start={googleStart} onBack={() => setView('login')} />;
  if (view === 'signup') return <SignupPage onBack={() => setView('login')} />;

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="auth-title">{t('auth.signIn')}</h2>
      {error && <p className="form-error" role="alert">{error}</p>}
      <FormField id="login-identifier" label={t('auth.identifier')} required hint={t('auth.identifierHint')}>
        <input id="login-identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </FormField>
      <FormField id="login-secret" label={t('auth.passwordOrPin')} required>
        <div className="input-with-button">
          <input id="login-secret" type={show ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="current-password" />
          <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? t('auth.hide') : t('auth.show')}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </FormField>
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        <LogIn size={19} aria-hidden /> {busy ? t('auth.signingIn') : t('auth.signIn')}
      </button>
      {features.googleClientId && (
        <>
          <div className="or-divider">
            <span>{t('google.or')}</span>
          </div>
          <GoogleButton text="signin_with" onCredential={handleGoogle} />
        </>
      )}
      <p className="field-hint auth-foot">{t('auth.staysSignedIn')}</p>
      {features.emailRecovery ? (
        <button type="button" className="btn btn-ghost btn-block forgot-link" onClick={() => setView('forgot')}>
          {t('forgot.link')}
        </button>
      ) : (
        <p className="field-hint">{t('auth.forgot')}</p>
      )}
      {features.signupMode !== 'ADMIN_ONLY' ? (
        <div className="auth-divider">
          <span>{t('signup.newHere')}</span>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setView('signup')}>
            <UserPlus size={18} aria-hidden /> {t('signup.create')}
          </button>
        </div>
      ) : (
        <p className="field-hint auth-foot">{t('signup.closedNote')}</p>
      )}
    </form>
  );
}
