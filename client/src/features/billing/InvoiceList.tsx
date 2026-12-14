import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatDay, fullName } from '../../lib/format';
import { formatMoney } from '../../lib/money';
import type { Invoice } from '../../lib/types';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';

/** Bills as a list of links; used by the billing page, the patient file and the patient's own page. */
export function InvoiceList({ items, basePath, showPatient = false }: { items: Invoice[]; basePath: string; showPatient?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((inv) => {
        const patient = typeof inv.patient === 'object' ? inv.patient : null;
        return (
          <li key={inv.id}>
            <Link to={`${basePath}/${inv.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">
                  <bdi dir="ltr">{inv.number}</bdi>
                </p>
                {showPatient && patient && <p className="truncate text-sm text-slate-700">{fullName(patient)}</p>}
                <p className="text-sm text-slate-500">{formatDay(inv.issueDate, lang)}</p>
              </div>
              <div className="text-end">
                <p className="font-semibold text-slate-900 tabular-nums">{formatMoney(inv.total, lang)}</p>
                {inv.status === 'partially_paid' && (
                  <p className="text-xs text-slate-500">{t('billing.leftToPay', { amount: formatMoney(inv.balance, lang) })}</p>
                )}
              </div>
              <InvoiceStatusBadge status={inv.status} />
              <ChevronRight className="size-4 shrink-0 text-slate-400 rtl:-scale-x-100" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
