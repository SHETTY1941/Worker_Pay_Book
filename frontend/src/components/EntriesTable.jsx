import { Lock, Pencil, Trash2 } from 'lucide-react';
import { formatDate, formatINR } from '../utils/format';
import { entryTypeLabel, quantityText } from '../utils/pay';
import { useI18n } from '../i18n/I18nProvider.jsx';

const TAG = { LEAVE: 'tag-leave', MONEY_TAKEN: 'tag-money', EXTRA_PAY: 'tag-extra', QUANTITY: 'tag-qty', TASK: 'tag-qty' };

/** A table on wide screens; each row becomes a card on phones (see .records-table CSS). */
export default function EntriesTable({ entries, worker, settledUpTo, onEdit, onDelete }) {
  const { t } = useI18n();

  const amountCell = (entry) => {
    if (entry.type === 'QUANTITY' || entry.type === 'TASK') return quantityText(entry.quantity, worker);
    if (entry.type === 'LEAVE') return <span className="muted">-</span>;
    return `${entry.type === 'EXTRA_PAY' ? '+ ' : ''}${formatINR(entry.amount)}`;
  };

  return (
    <table className="records-table">
      <thead>
        <tr>
          <th scope="col">{t('table.date')}</th>
          <th scope="col">{t('table.type')}</th>
          <th scope="col">{t('table.reason')}</th>
          <th scope="col" className="num">{t('table.amount')}</th>
          <th scope="col" className="actions-col">{t('table.actions')}</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const dateKey = String(entry.date).slice(0, 10);
          const locked = Boolean(settledUpTo && dateKey <= settledUpTo);
          const label = entryTypeLabel(entry, worker, t);
          const what = `${label}, ${formatDate(entry.date)}`;
          return (
            <tr key={entry._id} className={locked ? 'is-locked' : undefined}>
              <td data-label={t('table.date')} className="cell-date">{formatDate(entry.date)}</td>
              <td data-label={t('table.type')}>
                <span className={`tag ${TAG[entry.type]}`}>{label}</span>
              </td>
              <td data-label={t('table.reason')} className={`cell-reason${entry.reason ? '' : ' cell-empty'}`}>{entry.reason || <span className="muted">—</span>}</td>
              <td data-label={t('table.amount')} className={`num${entry.type === 'EXTRA_PAY' ? ' amount-plus' : ''}${entry.type === 'LEAVE' ? ' cell-empty' : ''}`}>
                {amountCell(entry)}
              </td>
              <td className="cell-actions">
                {locked ? (
                  <span className="locked-note" title={t('entry.lockedTitle')}>
                    <Lock size={15} aria-hidden /> {t('entry.paid')}
                  </span>
                ) : (
                  <>
                    <button type="button" className="icon-btn" onClick={() => onEdit(entry)} aria-label={t('entry.editLabel', { what })}>
                      <Pencil size={17} />
                    </button>
                    <button type="button" className="icon-btn icon-btn-danger" onClick={() => onDelete(entry)} aria-label={t('entry.deleteLabel', { what })}>
                      <Trash2 size={17} />
                    </button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
