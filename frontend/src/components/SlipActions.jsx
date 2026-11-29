import { MessageCircle, Printer } from 'lucide-react';
import { createPortal } from 'react-dom';
import SalarySummary from './SalarySummary.jsx';
import { buildSlipText, whatsappLink } from '../utils/slip';
import { useI18n } from '../i18n/I18nProvider.jsx';

/**
 * WhatsApp share and print/save-as-PDF for a calculation.
 * Printing uses the browser, which handles Telugu text properly.
 */
export default function SlipActions({ result, phone }) {
  const { t } = useI18n();
  const text = buildSlipText(result, t);

  return (
    <>
      <a className="btn btn-whatsapp" href={whatsappLink(text, phone)} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={18} aria-hidden /> {t('slip.whatsapp')}
      </a>
      <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
        <Printer size={18} aria-hidden /> {t('slip.print')}
      </button>
      {createPortal(
        <div className="print-slip" aria-hidden>
          <p className="print-brand">{t('app.name')}</p>
          <SalarySummary result={result} printMode />
          <div className="print-sign">
            <span>{t('slip.contractorSign')}</span>
            <span>{t('slip.workerSign')}</span>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
