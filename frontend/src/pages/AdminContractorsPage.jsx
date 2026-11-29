import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, Check, KeyRound, Mail, Phone, RotateCcw, Trash2, UserPlus, Users, X, Database } from 'lucide-react';
import useApi from '../hooks/useApi';
import { assignOldData, changeContractorStatus, deleteContractor, getAdminSettings, getContractors, resetContractorSecret } from '../services/adminService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { formatDate, formatDateTime } from '../utils/format';
import { validateCredentialsForm } from '../utils/validation';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import DeleteContractorModal from '../components/DeleteContractorModal.jsx';
import Modal from '../components/Modal.jsx';
import CredentialFields from '../components/CredentialFields.jsx';
import { ErrorState, EmptyState } from '../components/StateViews.jsx';
import { SkeletonRows } from '../components/Skeleton.jsx';

const TABS = ['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED'];

function ResetSecretModal({ contractor, onClose, onDone }) {
  const { t } = useI18n();
  const [values, setValues] = useState({ username: '', credentialType: 'PIN', secret: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const found = validateCredentialsForm(values, t, { skipUsername: true });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await resetContractorSecret(contractor.id, { credentialType: values.credentialType, secret: values.secret });
      onDone(t('admin.resetDone', { name: contractor.name }));
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t('admin.resetTitle', { name: contractor.name })}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" form="reset-secret-form" className="btn btn-primary" disabled={busy}>
            {busy ? t('common.saving') : t('admin.resetSave')}
          </button>
        </>
      }
    >
      <form id="reset-secret-form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <p className="field-hint field-hint-tight">{t('admin.resetHint')}</p>
        <CredentialFields idPrefix="adm" hideUsername values={values} errors={errors} onChange={(p) => setValues((v) => ({ ...v, ...p }))} />
      </form>
    </Modal>
  );
}

function OldDataBanner({ contractors, onAssigned }) {
  const { t } = useI18n();
  const toast = useToast();
  const settings = useApi(() => getAdminSettings(), []);
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const counts = settings.data?.unassigned || {};
  const total = (counts.workers || 0) + (counts.workentries || 0) + (counts.salarycalculations || 0);
  if (!total) return null;

  const assign = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const res = await assignOldData(target);
      toast.success(t('admin.oldAssigned', { count: res.data.assigned }));
      settings.reload();
      onAssigned();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="banner banner-info old-data">
      <Database size={18} aria-hidden />
      <span>{t('admin.oldData', { workers: counts.workers || 0, records: counts.workentries || 0 })}</span>
      <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t('admin.oldChoose')}>
        <option value="">{t('admin.oldChoose')}</option>
        {contractors.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} (@{c.username})
          </option>
        ))}
      </select>
      <button type="button" className="btn btn-secondary btn-sm" onClick={assign} disabled={!target || busy}>
        {t('admin.oldAssign')}
      </button>
    </div>
  );
}

export default function AdminContractorsPage() {
  const { t } = useI18n();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : null;
  const all = useApi(() => getContractors(), []);
  const counts = all.meta?.counts || {};
  // Default tab: pending if anyone is waiting, else active.
  const current = tab || (counts.PENDING ? 'PENDING' : 'ACTIVE');
  const list = (all.data || []).filter((c) => c.status === current);
  const activeContractors = (all.data || []).filter((c) => c.status === 'ACTIVE');

  const [confirm, setConfirm] = useState(null); // { contractor, action }
  const [resetting, setResetting] = useState(null);
  const [removing, setRemoving] = useState(null); // used account: needs username + admin password
  const [busy, setBusy] = useState(false);

  const act = async (contractor, action) => {
    setBusy(true);
    try {
      if (action === 'delete') await deleteContractor(contractor.id);
      else await changeContractorStatus(contractor.id, action);
      toast.success(t(`admin.done.${action}`, { name: contractor.name }));
      setConfirm(null);
      all.reload();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const needsConfirm = { reject: true, suspend: true, delete: true };
  const run = (contractor, action) => (needsConfirm[action] ? setConfirm({ contractor, action }) : act(contractor, action));

  if (all.loading && !all.data) return <SkeletonRows count={4} />;
  if (all.error) return <ErrorState message={getErrorMessage(all.error, t)} onRetry={all.reload} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('admin.title')}</h1>
          <p className="page-sub">{t('admin.subtitle', { active: counts.ACTIVE || 0, pending: counts.PENDING || 0 })}</p>
        </div>
        <Link to="/contractors/new" className="btn btn-primary">
          <UserPlus size={18} aria-hidden /> {t('admin.add')}
        </Link>
      </div>

      <OldDataBanner contractors={activeContractors} onAssigned={all.reload} />

      <div className="tabs tabs-wrap" role="tablist">
        {TABS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={current === s} className={current === s ? 'is-active' : ''} onClick={() => setParams({ tab: s })}>
            {t(`admin.tab.${s}`)} <span className={`tab-count${s === 'PENDING' && counts.PENDING ? ' tab-count-alert' : ''}`}>{counts[s] || 0}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Users} title={t(`admin.empty.${current}`)} />
      ) : (
        <ul className="contractor-list">
          {list.map((c) => (
            <li key={c.id} className="contractor-card">
              <div className="contractor-main">
                <span className="avatar" aria-hidden>{(c.name || c.username).trim().charAt(0).toUpperCase()}</span>
                <div className="contractor-text">
                  <strong>
                    {c.name} {c.googleLinked && <span className="google-chip" title={t('google.chipTitle')}>Google</span>}
                  </strong>
                  <span className="muted">@{c.username}</span>
                  <span className="contractor-facts">
                    {c.phone && (
                      <a href={`tel:${c.phone}`}>
                        <Phone size={14} aria-hidden /> {c.phone}
                      </a>
                    )}
                    {c.email && (
                      <span>
                        <Mail size={14} aria-hidden /> {c.email}
                        {c.emailVerified ? ' ✓' : ''}
                      </span>
                    )}
                  </span>
                  <span className="muted small">
                    {t('admin.joined', { date: formatDate(c.createdAt) })}
                    {c.status === 'ACTIVE' && ` · ${t('admin.workers', { count: c.workers })}`}
                    {c.lastLoginAt && ` · ${t('admin.lastLogin', { date: formatDateTime(c.lastLoginAt) })}`}
                  </span>
                </div>
              </div>
              <div className="contractor-actions">
                {(c.status === 'PENDING' || c.status === 'REJECTED') && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => run(c, 'approve')} disabled={busy}>
                    <Check size={16} aria-hidden /> {t('admin.approve')}
                  </button>
                )}
                {c.status === 'PENDING' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => run(c, 'reject')} disabled={busy}>
                    <X size={16} aria-hidden /> {t('admin.reject')}
                  </button>
                )}
                {c.status === 'SUSPENDED' && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => run(c, 'reactivate')} disabled={busy}>
                    <RotateCcw size={16} aria-hidden /> {t('admin.reactivate')}
                  </button>
                )}
                {(c.status === 'ACTIVE' || c.status === 'SUSPENDED') && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setResetting(c)}>
                    <KeyRound size={16} aria-hidden /> {t('admin.resetPin')}
                  </button>
                )}
                {c.status === 'ACTIVE' && (
                  <button type="button" className="btn btn-ghost btn-ghost-danger btn-sm" onClick={() => run(c, 'suspend')} disabled={busy}>
                    <Ban size={16} aria-hidden /> {t('admin.suspend')}
                  </button>
                )}
                {c.status === 'PENDING' || c.status === 'REJECTED' ? (
                  <button type="button" className="btn btn-ghost btn-ghost-danger btn-sm" onClick={() => run(c, 'delete')} disabled={busy}>
                    <Trash2 size={16} aria-hidden /> {t('common.delete')}
                  </button>
                ) : (
                  <button type="button" className="btn btn-ghost btn-ghost-danger btn-sm" onClick={() => setRemoving(c)} disabled={busy}>
                    <Trash2 size={16} aria-hidden /> {t('adminDelete.short')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {removing && (
        <DeleteContractorModal
          contractor={removing}
          onClose={() => setRemoving(null)}
          onDeleted={(c) => {
            setRemoving(null);
            toast.success(t('adminDelete.done', { name: c.name }));
            all.reload();
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          open
          title={t(`admin.confirm.${confirm.action}.title`, { name: confirm.contractor.name })}
          confirmLabel={t(`admin.${confirm.action === 'delete' ? 'deleteSignup' : confirm.action}`)}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={() => act(confirm.contractor, confirm.action)}
        >
          <p>{t(`admin.confirm.${confirm.action}.text`, { name: confirm.contractor.name })}</p>
        </ConfirmDialog>
      )}

      {resetting && (
        <ResetSecretModal
          contractor={resetting}
          onClose={() => setResetting(null)}
          onDone={(message) => {
            setResetting(null);
            toast.success(message);
          }}
        />
      )}
    </>
  );
}
