import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArchiveRestore, Calculator, CheckCircle2, History, MapPin, NotebookPen, Pencil, Phone, Plus, Trash2, Wallet } from 'lucide-react';
import useApi from '../hooks/useApi';
import { getWorker, deleteWorker, archiveWorker, restoreWorker } from '../services/workerService';
import { getEntries, deleteEntry } from '../services/entryService';
import { getErrorMessage, isNotFound } from '../services/api';
import { formatDate, formatINR } from '../utils/format';
import { payLine, entryTypeLabel } from '../utils/pay';
import { categoryInfo, categoryName } from '../utils/categories';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import BackLink from '../components/BackLink.jsx';
import EntriesTable from '../components/EntriesTable.jsx';
import Pagination from '../components/Pagination.jsx';
import AddEntryModal from '../components/AddEntryModal.jsx';
import EditEntryModal from '../components/EditEntryModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { ErrorState, EmptyState } from '../components/StateViews.jsx';
import { SkeletonProfile, SkeletonRows } from '../components/Skeleton.jsx';
import NotFoundPage from './NotFoundPage.jsx';

const PAGE_SIZE = 15;

export default function WorkerDetailsPage() {
  const { workerId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const [page, setPage] = useState(1);

  const workerReq = useApi(() => getWorker(workerId), [workerId]);
  const entriesReq = useApi(() => getEntries(workerId, { page, limit: PAGE_SIZE }), [workerId, page]);

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [entryToDelete, setEntryToDelete] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'delete' | 'archive'
  const [busy, setBusy] = useState(false);

  const worker = workerReq.data;
  const entries = entriesReq.data;
  const meta = entriesReq.meta;

  if (workerReq.loading && !worker) {
    return (
      <>
        <SkeletonProfile />
        <section className="panel">
          <SkeletonRows />
        </section>
      </>
    );
  }
  if (workerReq.error) {
    return isNotFound(workerReq.error) ? <NotFoundPage what="worker" /> : <ErrorState message={getErrorMessage(workerReq.error, t)} onRetry={workerReq.reload} />;
  }

  const settlement = worker.settlement || {};
  const settledUpTo = settlement.settledUpTo;
  const inactive = worker.status === 'INACTIVE';
  const entryLabel = (e) => entryTypeLabel(e, worker, t);
  const { icon: CategoryIcon } = categoryInfo(worker.category);
  const counted = worker.payType === 'PER_UNIT' || worker.payType === 'PER_TASK';

  const showFirstPage = () => (page === 1 ? entriesReq.reload() : setPage(1));

  const handleEntrySaved = (message) => {
    setAddOpen(false);
    setEditing(null);
    toast.success(message);
    showFirstPage();
  };

  const handleDeleteEntry = async () => {
    setBusy(true);
    try {
      await deleteEntry(entryToDelete._id);
      toast.success(t('entry.deleted'));
      setEntryToDelete(null);
      if (entries.length === 1 && page > 1) setPage(page - 1);
      else entriesReq.reload();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    setBusy(true);
    try {
      if (confirm === 'delete') {
        await deleteWorker(workerId);
        toast.success(t('worker.deleted', { name: worker.name }));
        navigate('/');
        return;
      }
      await archiveWorker(workerId);
      toast.success(t('worker.archived', { name: worker.name }));
      setConfirm(null);
      workerReq.reload();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    try {
      await restoreWorker(workerId);
      toast.success(t('worker.restored', { name: worker.name }));
      workerReq.reload();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  return (
    <>
      <BackLink to={inactive ? '/?show=inactive' : '/'}>{t('nav.workers')}</BackLink>

      {inactive && (
        <div className="banner banner-muted">
          <Archive size={18} aria-hidden />
          <span>{t('worker.inactiveBanner', { date: worker.archivedAt ? formatDate(worker.archivedAt) : '' })}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleRestore}>
            <ArchiveRestore size={16} aria-hidden /> {t('worker.restore')}
          </button>
        </div>
      )}

      <section className="profile">
        <div className="profile-main">
          <span className="avatar avatar-lg avatar-icon" aria-hidden>
            <CategoryIcon size={30} />
          </span>
          <div>
            <h1>{worker.name}</h1>
            <p className="profile-category">
              <span className="category-chip">{categoryName(worker, t)}</span>
              <span className="muted">{t(`group.${worker.group || 'WORK'}`)}</span>
            </p>
            <ul className="profile-facts">
              {worker.village && (
                <li>
                  <MapPin size={16} aria-hidden /> {worker.village}
                </li>
              )}
              <li>
                <Phone size={16} aria-hidden />
                {worker.phone ? <a href={`tel:${worker.phone}`}>{worker.phone}</a> : <span className="muted">{t('worker.noPhone')}</span>}
              </li>
              <li className="fact-strong">
                <Wallet size={16} aria-hidden /> {payLine(worker, t)}
              </li>
            </ul>
            {settledUpTo ? (
              <p className="settled-line">
                <CheckCircle2 size={16} aria-hidden /> {t('worker.settledUpTo', { date: formatDate(settledUpTo) })}
                {settlement.balance !== 0 && (
                  <span className={settlement.balance > 0 ? 'tone-plus' : 'tone-minus'}>
                    {' · '}
                    {t(settlement.balance > 0 ? 'worker.balanceToWorker' : 'worker.balanceFromWorker', { amount: formatINR(Math.abs(settlement.balance)) })}
                  </span>
                )}
              </p>
            ) : (
              <p className="settled-line muted">{t('worker.notPaidYet')}</p>
            )}
          </div>
        </div>

        <div className="profile-actions">
          <Link to={`/workers/${workerId}/calculate`} className="btn btn-primary btn-lg">
            <Calculator size={19} aria-hidden /> {counted ? t('worker.calculateBill') : t('worker.calculate')}
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(true)}>
            <Plus size={18} aria-hidden /> {t('entry.addTitle')}
          </button>
          <Link to={`/workers/${workerId}/calculations`} className="btn btn-secondary">
            <History size={18} aria-hidden /> {t('worker.savedCalculations')}
          </Link>
          <div className="profile-actions-minor">
            <Link to={`/workers/${workerId}/edit`} className="btn btn-ghost">
              <Pencil size={17} aria-hidden /> {t('common.edit')}
            </Link>
            {!inactive && (
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm('archive')}>
                <Archive size={17} aria-hidden /> {t('worker.archive')}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-ghost-danger" onClick={() => setConfirm('delete')}>
              <Trash2 size={17} aria-hidden /> {t('common.delete')}
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>{counted ? t('worker.recordsCounted') : t('worker.records')}</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAddOpen(true)}>
            <Plus size={16} aria-hidden /> {t('entry.addTitle')}
          </button>
        </div>

        {entriesReq.loading && !entries && <SkeletonRows />}
        {entriesReq.error && <ErrorState message={getErrorMessage(entriesReq.error, t)} onRetry={entriesReq.reload} />}
        {entries && entries.length === 0 && !entriesReq.error && (
          <EmptyState
            icon={NotebookPen}
            title={t('worker.noRecords')}
            text={t('worker.noRecordsText')}
            action={
              <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
                <Plus size={18} aria-hidden /> {t('entry.addTitle')}
              </button>
            }
          />
        )}
        {entries && entries.length > 0 && (
          <div className={entriesReq.loading ? 'is-refreshing' : undefined}>
            <EntriesTable entries={entries} worker={worker} settledUpTo={settledUpTo} onEdit={setEditing} onDelete={setEntryToDelete} />
            {meta && <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={setPage} />}
          </div>
        )}
      </section>

      <AddEntryModal open={addOpen} worker={worker} settledUpTo={settledUpTo} onClose={() => setAddOpen(false)} onSaved={handleEntrySaved} />
      <EditEntryModal entry={editing} worker={worker} settledUpTo={settledUpTo} onClose={() => setEditing(null)} onSaved={handleEntrySaved} />

      <ConfirmDialog
        open={!!entryToDelete}
        title={t('entry.deleteTitle')}
        confirmLabel={t('entry.deleteConfirm')}
        busyLabel={t('common.deleting')}
        busy={busy}
        onCancel={() => setEntryToDelete(null)}
        onConfirm={handleDeleteEntry}
      >
        {entryToDelete && (
          <p>
            {t('entry.deleteText', {
              what: entryLabel(entryToDelete),
              date: formatDate(entryToDelete.date),
              amount: entryToDelete.type === 'MONEY_TAKEN' || entryToDelete.type === 'EXTRA_PAY' ? ` (${formatINR(entryToDelete.amount)})` : '',
            })}
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'archive'}
        title={t('worker.archiveTitle', { name: worker.name })}
        confirmLabel={t('worker.archive')}
        tone="neutral"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        <p>{t('worker.archiveText')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'delete'}
        title={t('worker.deleteTitle', { name: worker.name })}
        confirmLabel={t('worker.deleteConfirm')}
        busyLabel={t('common.deleting')}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        <p>{t('worker.deleteText', { name: worker.name })}</p>
        {!inactive && <p className="muted">{t('worker.deleteArchiveHint')}</p>}
        <p className="muted">{t('worker.cannotUndo')}</p>
      </ConfirmDialog>
    </>
  );
}
