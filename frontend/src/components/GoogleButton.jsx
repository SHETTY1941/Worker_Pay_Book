import { useEffect, useRef, useState } from 'react';
import { googleNonce } from '../services/authService';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let scriptPromise = null;

/** Loads Google Identity Services once. */
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = SCRIPT_SRC;
      el.async = true;
      el.defer = true;
      el.onload = () => resolve();
      el.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load Google sign-in.'));
      };
      document.head.appendChild(el);
    });
  }
  return scriptPromise;
}

/**
 * The official "Sign in with Google" button.
 * Each press uses a fresh single-use nonce from our server, which the server
 * checks inside Google's signed token, so a captured token cannot be replayed.
 */
export default function GoogleButton({ text = 'signin_with', onCredential, onError }) {
  const { features } = useAuth();
  const { lang, t } = useI18n();
  const box = useRef(null);
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState(false);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [res] = await Promise.all([googleNonce(), loadGoogleScript()]);
        if (cancelled || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: features.googleClientId,
          nonce: res.data.nonce,
          callback: (response) => {
            // The nonce is now spent; prepare a fresh one for the next press.
            setRound((r) => r + 1);
            if (response?.credential) callbackRef.current(response.credential);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
          itp_support: true,
        });
        box.current.innerHTML = '';
        window.google.accounts.id.renderButton(box.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text,
          logo_alignment: 'center',
          width: Math.min(box.current.offsetWidth || 320, 400),
          locale: lang === 'te' ? 'te' : 'en',
        });
        setFailed(false);
      } catch (err) {
        if (!cancelled) {
          setFailed(true);
          onError?.(err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features.googleClientId, lang, text, round]);

  if (!features.googleClientId) return null;
  return (
    <div className="google-button-wrap">
      <div ref={box} className="google-button" />
      {failed && <p className="field-hint">{t('google.loadFailed')}</p>}
    </div>
  );
}
