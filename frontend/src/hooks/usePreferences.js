import { useCallback, useEffect, useState } from 'react';

const KEY = 'cwm_preferences';
const DEFAULTS = { attendanceEnabled: false };

function read() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Per-device settings, shared across components via a window event. */
export default function usePreferences() {
  const [prefs, setPrefs] = useState(read);

  useEffect(() => {
    const sync = () => setPrefs(read());
    window.addEventListener('cwm:preferences', sync);
    return () => window.removeEventListener('cwm:preferences', sync);
  }, []);

  const update = useCallback((patch) => {
    const next = { ...read(), ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    setPrefs(next);
    window.dispatchEvent(new Event('cwm:preferences'));
  }, []);

  return [prefs, update];
}
