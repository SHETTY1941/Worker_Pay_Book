import { AlertTriangle } from 'lucide-react';
import Modal from './Modal.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function ConfirmDialog({ open, title, children, confirmLabel, busyLabel, tone = 'danger', busy, onConfirm, onCancel }) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      busy={busy}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="button" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy} data-autofocus>
            {busy ? busyLabel || t('common.working') : confirmLabel || t('common.delete')}
          </button>
        </>
      }
    >
      <div className="confirm-body">
        <span className={`confirm-icon${tone === 'danger' ? '' : ' confirm-icon-neutral'}`} aria-hidden>
          <AlertTriangle size={22} />
        </span>
        <div>{children}</div>
      </div>
    </Modal>
  );
}
