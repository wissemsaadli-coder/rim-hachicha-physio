import { useTranslation } from 'react-i18next';
import { Logo } from '../../components/Logo';
import { formatDay, fullName } from '../../lib/format';
import { useDocumentTitle } from '../../lib/useDocumentTitle';
import { formatMoney } from '../../lib/money';
import { clinicName } from '../clinic/brand';
import type { Invoice, Issuer, PatientRef } from '../../lib/types';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';

interface Props {
  invoice: Invoice;
  issuer: Issuer;
  patient: PatientRef;
}

/** The bill as printed or saved as PDF: practice, patient, lines, totals and payments. */
export function InvoiceDocument({ invoice, issuer, patient }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const money = (m: number) => formatMoney(m, lang);
  const cancelled = invoice.status === 'cancelled';
  useDocumentTitle(t('billing.invoiceNumber', { number: invoice.number }));

  return (
    <article className="print-area rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-10" aria-label={t('billing.invoiceNumber', { number: invoice.number })}>
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
        <div className="space-y-1 text-sm text-slate-600">
          <div className="mb-3">
            <Logo />
          </div>
          <p className="font-semibold text-slate-900">{clinicName(issuer, lang)}</p>
          {issuer.address && <p className="whitespace-pre-line">{issuer.address}</p>}
          {issuer.phone && (
            <p>
              <bdi dir="ltr">{issuer.phone}</bdi>
            </p>
          )}
          {issuer.email && (
            <p>
              <bdi dir="ltr">{issuer.email}</bdi>
            </p>
          )}
          {issuer.taxId && (
            <p>
              {t('billing.taxIdLabel')} : <bdi dir="ltr">{issuer.taxId}</bdi>
            </p>
          )}
        </div>
        <div className="space-y-1 text-sm sm:text-end">
          <h1 className="text-2xl font-bold text-slate-900">{t('billing.invoice')}</h1>
          <p className="font-medium text-slate-700">
            {t('billing.no')} <bdi dir="ltr">{invoice.number}</bdi>
          </p>
          <p className="text-slate-600">{t('billing.issuedOn', { date: formatDay(invoice.issueDate, lang, 'long') })}</p>
          {invoice.dueDate && <p className="text-slate-600">{t('billing.dueOn', { date: formatDay(invoice.dueDate, lang, 'long') })}</p>}
          <div className="pt-1">
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>
      </header>

      <section className="py-6 text-sm">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('billing.billedTo')}</p>
        <p className="mt-1 font-semibold text-slate-900">{fullName(patient)}</p>
        {(patient.phone || patient.email) && (
          <p className="text-slate-600">
            <bdi dir="ltr">{[patient.phone, patient.email].filter(Boolean).join(' · ')}</bdi>
          </p>
        )}
      </section>

      {cancelled && (
        <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm font-medium text-slate-700">
          {t('billing.cancelledNotice')}
          {invoice.cancelReason && ` — ${invoice.cancelReason}`}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th scope="col" className="py-2 pe-4 text-start font-medium">{t('billing.description')}</th>
              <th scope="col" className="px-4 py-2 text-end font-medium">{t('billing.quantity')}</th>
              <th scope="col" className="px-4 py-2 text-end font-medium">{t('billing.unitPrice')}</th>
              <th scope="col" className="py-2 ps-4 text-end font-medium">{t('billing.amount')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoice.items.map((item) => (
              <tr key={item.id}>
                <td className="py-3 pe-4 text-slate-900">{item.description}</td>
                <td className="px-4 py-3 text-end tabular-nums">{item.quantity}</td>
                <td className="px-4 py-3 text-end whitespace-nowrap tabular-nums">{money(item.unitPrice)}</td>
                <td className="py-3 ps-4 text-end whitespace-nowrap tabular-nums">{money(item.quantity * item.unitPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="ms-auto mt-6 w-full max-w-xs space-y-2 text-sm">
        <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold text-slate-900">
          <dt>{t('billing.total')}</dt>
          <dd className="tabular-nums">{money(invoice.total)}</dd>
        </div>
        <div className="flex justify-between text-slate-600">
          <dt>{t('billing.paid')}</dt>
          <dd className="tabular-nums">{money(invoice.paid)}</dd>
        </div>
        {!cancelled && (
          <div className="flex justify-between font-semibold text-slate-900">
            <dt>{t('billing.balance')}</dt>
            <dd className="tabular-nums">{money(invoice.balance)}</dd>
          </div>
        )}
      </dl>

      {invoice.payments.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">{t('billing.payments')}</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-slate-600">
                  {formatDay(p.date, lang)} · {t(`billing.method.${p.method}`)}
                  {p.reference && (
                    <>
                      {' · '}
                      <bdi>{p.reference}</bdi>
                    </>
                  )}
                </span>
                <span className="tabular-nums text-slate-900">{money(p.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {invoice.notes && <p className="mt-8 border-t border-slate-200 pt-4 text-sm whitespace-pre-wrap text-slate-600">{invoice.notes}</p>}
    </article>
  );
}
