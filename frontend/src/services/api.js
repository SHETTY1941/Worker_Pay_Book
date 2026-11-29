import axios from 'axios';

const TOKEN_KEY = 'cwm_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

// Same-origin by default: online, the backend serves this app and the API from one address;
// on your laptop, Vite forwards /api to the backend (see vite.config.js).
// Set VITE_API_URL only if the API lives on a different address.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  // A free hosted backend may be asleep; waking it can take up to a minute.
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const MAX_RETRIES = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Should a failed request be sent again automatically?
 * - "Server busy" (503 SERVER_BUSY): the server did nothing, so any request is safe to repeat.
 * - Reading (GET): also after a network error or a temporary host error (502/503/504),
 *   for example while a sleeping server wakes up.
 * - Saving (POST/PUT/DELETE) after a network error is NOT repeated: the server may already
 *   have saved it, and a repeat could record the same advance or leave twice.
 */
function retryDelay(error) {
  const config = error?.config;
  if (!config || (config.retryCount || 0) >= MAX_RETRIES || error.code === 'ERR_CANCELED') return null;
  const status = error.response?.status;
  const method = (config.method || 'get').toLowerCase();
  const busy = status === 503 && error.response?.data?.code === 'SERVER_BUSY';
  const reading = method === 'get' || method === 'head';
  const temporary = !error.response && error.code !== 'ECONNABORTED' ? true : [502, 503, 504].includes(status);
  if (!busy && !(reading && temporary)) return null;
  const attempt = (config.retryCount || 0) + 1;
  const suggested = Number(error.response?.headers?.['retry-after']) * 1000;
  // 1 s, 2 s, 4 s (or what the server asked for), plus a little randomness so many phones don't retry at once
  return Math.min(suggested || 1000 * 2 ** (attempt - 1), 8000) + Math.floor(Math.random() * 400);
}

// Unwrap { success, data, message, meta }. A 401 means the session ended: tell the app.
api.interceptors.response.use(
  (response) => (response.config.responseType === 'blob' ? response : response.data),
  async (error) => {
    const delay = retryDelay(error);
    if (delay !== null) {
      error.config.retryCount = (error.config.retryCount || 0) + 1;
      await sleep(delay);
      return api(error.config);
    }
    if (error?.response?.status === 401 && error.response.data?.code === 'AUTH_REQUIRED') {
      setToken(null);
      window.dispatchEvent(new Event('cwm:signed-out'));
    }
    return Promise.reject(error);
  }
);

// Server messages that have a translation; everything else is shown as sent.
const CODE_KEYS = {
  PERIOD_LOCKED: 'error.periodLocked',
  STALE_CALCULATION: 'error.staleCalculation',
  BAD_CREDENTIALS: 'error.badCredentials',
  AUTH_REQUIRED: 'error.authRequired',
  SETUP_CODE_REQUIRED: 'error.setupCodeRequired',
  EMAIL_FAILED: 'error.emailFailed',
  ACCOUNT_PENDING: 'error.accountPending',
  ACCOUNT_REJECTED: 'error.accountRejected',
  ACCOUNT_SUSPENDED: 'error.accountSuspended',
  SIGNUP_CLOSED: 'error.signupClosed',
  LOCKED: 'error.locked',
  GOOGLE_INVALID: 'error.googleInvalid',
  GOOGLE_EMAIL_UNVERIFIED: 'error.googleUnverified',
  GOOGLE_NOT_LINKED: 'error.googleNotLinked',
  GOOGLE_IN_USE: 'error.googleInUse',
  GOOGLE_SIGNUP_EXPIRED: 'error.googleExpired',
  GOOGLE_NOT_CONFIGURED: 'error.googleOff',
  EMAIL_NOT_CONFIGURED: 'error.emailOff',
  SERVER_BUSY: 'error.busy',
  DB_UNAVAILABLE: 'error.dbUnavailable',
  ALREADY_RUNNING: 'error.alreadyRunning',
};

/** A readable message for any request failure. Pass `t` to translate known cases. */
export function getErrorMessage(error, t) {
  const data = error?.response?.data;
  if (t && data?.code && CODE_KEYS[data.code]) return t(CODE_KEYS[data.code]);
  if (t && error?.response?.status === 429) return t('error.tooMany');
  if (data?.message) return data.message;
  if (error?.code === 'ECONNABORTED') return t ? t('error.timeout') : 'The server took too long to respond. Try again.';
  if (error?.request && !error.response) return t ? t('error.network') : 'Cannot reach the server. Check that the backend is running.';
  return error?.message || (t ? t('error.generic') : 'Something went wrong.');
}

/** Field-level errors from a 400 response, e.g. { name: 'Worker name is required.' }. */
export function getFieldErrors(error) {
  return error?.response?.data?.errors || {};
}

export function isNotFound(error) {
  return error?.response?.status === 404 || (error?.response?.status === 400 && /id\b/i.test(error?.response?.data?.message || ''));
}

export default api;
