import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { deleteMyAccount, getAuthStatus, getMe, googleSignIn, googleSignup, login as apiLogin, logout as apiLogout, resetWithCode, setupLogin, signup as apiSignup } from '../services/authService';
import { getToken, setToken } from '../services/api';

const AuthContext = createContext(null);

/** status: 'loading' | 'setup' | 'signedOut' | 'signedIn' | 'offline' */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });
  // What the server supports: { emailRecovery, emailPreview }
  const [features, setFeatures] = useState({ emailRecovery: false, emailPreview: false, signupMode: 'APPROVAL', googleClientId: null });

  const check = useCallback(async () => {
    setState({ status: 'loading', user: null });
    try {
      const res = await getAuthStatus();
      setFeatures({ emailRecovery: Boolean(res.data.emailRecovery), emailPreview: Boolean(res.data.emailPreview), signupMode: res.data.signupMode || 'APPROVAL', googleClientId: res.data.googleClientId || null });
      if (getToken()) {
        try {
          const me = await getMe();
          setState({ status: 'signedIn', user: me.data });
          return;
        } catch (err) {
          if (err?.response?.status !== 401) throw err;
        }
      }
      setState({ status: res.data.setupRequired ? 'setup' : 'signedOut', user: null });
    } catch {
      setState({ status: 'offline', user: null });
    }
  }, []);

  useEffect(() => {
    check();
    const onSignedOut = () => setState({ status: 'signedOut', user: null });
    window.addEventListener('cwm:signed-out', onSignedOut);
    return () => window.removeEventListener('cwm:signed-out', onSignedOut);
  }, [check]);

  const signIn = useCallback(async (identifier, secret) => {
    const res = await apiLogin({ identifier, secret });
    setToken(res.data.token);
    setState({ status: 'signedIn', user: res.data.user });
  }, []);

  const createLogin = useCallback(async (details) => {
    const res = await setupLogin(details);
    setToken(res.data.token);
    setState({ status: 'signedIn', user: res.data.user });
  }, []);

  /** Returns 'PENDING' when the admin must approve first, otherwise signs in. */
  const signUp = useCallback(async (details) => {
    const res = await apiSignup(details);
    if (res.data.token) {
      setToken(res.data.token);
      setState({ status: 'signedIn', user: res.data.user });
    }
    return res.data.status;
  }, []);

  /** Signs in, or returns { needsSignup, signupTicket, profile } for a new Google user. */
  const signInWithGoogle = useCallback(async (credential) => {
    const res = await googleSignIn(credential);
    if (res.data.token) {
      setToken(res.data.token);
      setState({ status: 'signedIn', user: res.data.user });
    }
    return res.data;
  }, []);

  const completeGoogleSignup = useCallback(async (details) => {
    const res = await googleSignup(details);
    if (res.data.token) {
      setToken(res.data.token);
      setState({ status: 'signedIn', user: res.data.user });
    }
    return res.data.status;
  }, []);

  /** Permanently deletes the signed-in account, then returns to the start screen. */
  const deleteAccount = useCallback(
    async (details) => {
      await deleteMyAccount(details);
      setToken(null);
      await check(); // shows sign-in, or first-time setup if the admin account was deleted
    },
    [check]
  );

  const resetLogin = useCallback(async (details) => {
    const res = await resetWithCode(details);
    setToken(res.data.token);
    setState({ status: 'signedIn', user: res.data.user });
    return res.data.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      /* already invalid: sign out locally anyway */
    }
    setToken(null);
    setState({ status: 'signedOut', user: null });
  }, []);

  const setUser = useCallback((user) => setState((s) => ({ ...s, user })), []);

  const value = useMemo(
    () => ({ ...state, features, retry: check, signIn, signUp, signInWithGoogle, completeGoogleSignup, createLogin, resetLogin, signOut, deleteAccount, setUser }),
    [state, features, check, signIn, signUp, signInWithGoogle, completeGoogleSignup, createLogin, resetLogin, signOut, deleteAccount, setUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
