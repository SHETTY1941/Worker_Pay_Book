import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, Save, Users } from 'lucide-react';
import useApi from '../hooks/useApi';
import { getAttendance, saveAttendance } from '../services/attendanceService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { addDaysISO, formatDate, formatINR, todayISO, weekdayOf } from '../utils/format';
import { validateAmount, validateQuantity } from '../utils/validation';
import { categoryInfo, categoryName, formatQty } from '../utils/categories';
import { entryTypeLabel, quantityText } from '../utils/pay';
import GroupFilter from '../components/GroupFilter.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import LeaveChoice from '../components/LeaveChoice.jsx';
import { ErrorState, EmptyState } from '../components/StateViews.jsx';
import { SkeletonRows } from '../components/Skeleton.jsx';

const EMPTY_ROW = { leave: '', amount: '', quantity: '', reason: '' };
const isChanged = (r) => Boolean(r.leave || r.amount !== '' || r.quantity !== '');

/** One screen to record a whole day: who was absent, deliveries and pieces, and who took money. */
export default function AttendancePage() {
  const { t } = useI18n();
  const toast = useToast();
  const [date, setDate] = useState(todayISO);
  const { data: workers, loading, error, reload } = useApi(() => getAttendance(date), [date]);
  const [rows, setRows] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [group, setGroup] = useState('');

  useEffect(() => {
    setRows({});
    setErrors({});
  }, [date]);

  const rowOf = (id) => rows[id] || EMPTY_ROW;
  const update = (id, patch) => {
    setRows((r) => ({ ...r, [id]: { ...rowOf(id), ...patch } }));
    setErrors((e) => ({ ...e, [id]: undefined }));
  };

  const changes = useMemo(() => Object.entries(rows).filter(([, r]) => isChanged(r)), [rows]);
  const groupCounts = useMemo(() => {
    const c = { WORK: 0, HOME: 0 };
    for (const w of workers || []) c[w.group === 'HOME' ? 'HOME' : 'WORK'] += 1;
    return c;
  }, [workers]);
  const shown = useMemo(() => (workers || []).filter((w) => !group || (w.group || 'WORK') === group), [workers, group]);

  const handleSave = async () => {
    const found = {};
    for (const [id, r] of changes) {
      if (r.amount !== '') {
        const e = validateAmount(r.amount, t);
        if (e) found[id] = e;
      }
      if (r.quantity !== '') {
        const e = validateQuantity(r.quantity, t);
        if (e) found[id] = e;
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const items = changes.map(([workerId, r]) => ({
        workerId,
        leave: r.leave || 'NONE',
        amount: r.amount === '' ? null : Number(r.amount),
        quantity: r.quantity === '' ? null : Number(r.quantity),
        reason: r.reason.trim(),
      }));
      const res = await saveAttendance(date, items);
      const { leaveSaved, moneySaved, quantitySaved = 0, skippedLeave } = res.data;
      toast.success(
        t('today.saved', { leave: leaveSaved, money: moneySaved }) +
          (quantitySaved ? ` ${t('today.savedQty', { count: quantitySaved })}` : '') +
          (skippedLeave ? ` ${t('today.skipped', { count: skippedLeave })}` : '')
      );
      setRows({});
      reload();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      toast.error(getErrorMessage(err, t));
      if (Object.keys(fieldErrors).length) setErrors({});
    } finally {
      setSaving(false);
    }
  };

  const existingLabel = (e, w) => {
    if (e.type === 'LEAVE') return entryTypeLabel(e, w, t);
    if (e.type === 'QUANTITY' || e.type === 'TASK') return quantityText(e.quantity, w);
    return `${t(`type.${e.type}`)} ${formatINR(e.amount)}`;
  };
  const tagOf = (e) => (e.type === 'LEAVE' ? 'tag-leave' : e.type === 'EXTRA_PAY' ? 'tag-extra' : e.type === 'MONEY_TAKEN' ? 'tag-money' : 'tag-qty');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('today.title')}</h1>
          <p className="page-sub">{t('today.subtitle')}</p>
        </div>
      </div>

      <div className="day-picker">
        <button type="button" className="icon-btn" onClick={() => setDate((d) => addDaysISO(d, -1))} aria-label={t('today.prevDay')}>
          <ChevronLeft size={20} />
        </button>
        <label className="day-picker-main">
          <span className="day-weekday">{weekdayOf(date)}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t('entry.date')} />
        </label>
        <button type="button" className="icon-btn" onClick={() => setDate((d) => addDaysISO(d, 1))} aria-label={t('today.nextDay')}>
          <ChevronRight size={20} />
        </button>
        {date !== todayISO() && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDate(todayISO())}>
            {t('today.goToday')}
          </button>
        )}
      </div>

      {loading && !workers && <SkeletonRows count={6} />}
      {error && <ErrorState message={getErrorMessage(error, t)} onRetry={reload} />}
      {workers && workers.length === 0 && (
        <EmptyState
          icon={Users}
          title={t('dashboard.emptyTitle')}
          action={
            <Link to="/workers/new" className="btn btn-primary">
              {t('dashboard.add')}
            </Link>
          }
        />
      )}

      {workers && workers.length > 0 && groupCounts.WORK > 0 && groupCounts.HOME > 0 && <GroupFilter value={group} counts={groupCounts} onChange={setGroup} />}

      {workers && workers.length > 0 && (
        <ul className={`attendance-list${loading ? ' is-refreshing' : ''}`}>
          {shown.map((w) => {
            const r = rowOf(w._id);
            const hasLeave = w.entries.some((e) => e.type === 'LEAVE');
            const { icon: Icon } = categoryInfo(w.category);
            const perUnit = w.payType === 'PER_UNIT';
            const perTask = w.payType === 'PER_TASK';
            return (
              <li key={w._id} className={`attendance-row${w.locked ? ' is-locked' : ''}${isChanged(r) ? ' is-changed' : ''}`}>
                <div className="attendance-who">
                  <span className="attendance-title">
                    <Icon size={18} aria-hidden className="attendance-icon" />
                    <Link to={`/workers/${w._id}`} className="attendance-name">{w.name}</Link>
                  </span>
                  <span className="muted">{[categoryName(w, t), w.village].filter(Boolean).join(' · ')}</span>
                  {w.entries.length > 0 && (
                    <span className="existing-chips">
                      {w.entries.map((e) => (
                        <span key={e._id} className={`tag ${tagOf(e)}`}>
                          {existingLabel(e, w)}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                {w.locked ? (
                  <p className="locked-note">
                    <Lock size={15} aria-hidden /> {t('today.locked', { date: formatDate(w.settledUpTo) })}
                  </p>
                ) : (
                  <div className="attendance-inputs">
                    {perUnit && (
                      <div className="delivery-inputs">
                        {!hasLeave && (
                          <button
                            type="button"
                            className={`toggle-pill${r.leave === 'FULL' ? ' is-on' : ''}`}
                            aria-pressed={r.leave === 'FULL'}
                            onClick={() => update(w._id, { leave: r.leave === 'FULL' ? '' : 'FULL', quantity: '' })}
                          >
                            {t('entry.notDelivered')}
                          </button>
                        )}
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.25"
                          disabled={r.leave === 'FULL'}
                          placeholder={w.dailyQuantity ? t('today.usualQty', { qty: formatQty(w.dailyQuantity), unit: w.unitName }) : t('today.qtyPlaceholder', { unit: w.unitName })}
                          value={r.quantity}
                          onChange={(e) => update(w._id, { quantity: e.target.value })}
                          aria-label={t('today.qtyFor', { name: w.name })}
                        />
                      </div>
                    )}
                    {perTask && (
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="1"
                        placeholder={t('today.countPlaceholder', { task: w.taskName })}
                        value={r.quantity}
                        onChange={(e) => update(w._id, { quantity: e.target.value })}
                        aria-label={t('today.qtyFor', { name: w.name })}
                      />
                    )}
                    {!perUnit && !perTask && (hasLeave ? (
                      <p className="muted small">{t('today.alreadyLeave')}</p>
                    ) : (
                      <LeaveChoice name={`leave-${w._id}`} value={r.leave} onChange={(v) => update(w._id, { leave: v })} compact />
                    ))}
                    <div className="attendance-money">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="1"
                        step="0.01"
                        placeholder={t('today.moneyPlaceholder')}
                        value={r.amount}
                        onChange={(e) => update(w._id, { amount: e.target.value })}
                        aria-label={t('today.moneyFor', { name: w.name })}
                        aria-invalid={!!errors[w._id]}
                      />
                      {isChanged(r) && (
                        <input
                          placeholder={t('entry.reason')}
                          value={r.reason}
                          maxLength={200}
                          onChange={(e) => update(w._id, { reason: e.target.value })}
                          aria-label={t('today.reasonFor', { name: w.name })}
                        />
                      )}
                    </div>
                    {errors[w._id] && <p className="field-error">{errors[w._id]}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {changes.length > 0 && (
        <div className="save-bar">
          <span>{t('today.changes', { count: changes.length })}</span>
          <button type="button" className="btn btn-secondary" onClick={() => setRows({})} disabled={saving}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            <Save size={18} aria-hidden /> {saving ? t('common.saving') : t('today.save')}
          </button>
        </div>
      )}
    </>
  );
}
