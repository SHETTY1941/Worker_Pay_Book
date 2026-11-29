import { useEffect, useState } from 'react';
import { Loader } from './StateViews.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

/**
 * First screen while the app checks the server. A free hosted server that was asleep
 * needs up to a minute to wake, so after a few seconds we say so instead of looking stuck.
 */
export default function StartupLoader() {
  const { t } = useI18n();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, []);
  return (
    <>
      <Loader label={slow ? t('startup.waking') : undefined} />
      {slow && <p className="field-hint startup-hint">{t('startup.wakingHint')}</p>}
    </>
  );
}
