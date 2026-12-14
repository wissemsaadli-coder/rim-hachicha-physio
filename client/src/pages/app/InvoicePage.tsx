import { ArrowLeft, Ban, Banknote, Pencil, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { TextArea } from '../../components/ui/TextArea';
import { useCancelInvoice, useInvoice, useRemovePayment } from '../../features/billing/api';
import { InvoiceDocument } from '../../features/billing/InvoiceDocument';
import { InvoiceFormModal } from '../../features/billing/InvoiceFormModal';
import { PaymentModal } from '../../features/billing/PaymentModal';
import { errorMessage } from '../../lib/errors';
import { formatDay, fullName } from '../../lib/format';
import { formatMoney } from '../../lib/money';
import type { Payment } from '../../lib/types';

export function InvoicePage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { data, isLoading, isError, error } = useInvoice(id);
  const cancel = useCancelInvoice(id);
  const removePayment = useRemovePayment(id);
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState<Payment | null>(null);

  if (isLoading) return <PageLoader />;
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  const { invoice, issuer } = data;
  const patient = typeof invoice.patient === 'object' ? invoice.patient : null;
  const patientId = patient?.id ?? patient?._id;
  const canWrite = can('billing.write');
  const open = invoice.status !== 'cancelled';
  const money = (m: number) => formatMoney(m, i18n.language);

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/billing" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
          {t('billing.title')}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            {t('billing.print')}
          </Button>
          {canWrite && open && (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden />
                {t('common.edit')}
              </Button>
              {invoice.payments.length === 0 && (
                <Button variant="secondary" onClick={() => setCancelling(true)}>
                  <Ban className="size-4" aria-hidden />
                  {t('billing.cancelInvoice')}
                </Button>
              )}
              {invoice.balance > 0 && (
                <Button onClick={() => setPaying(true)}>
                  <Banknote className="size-4" aria-hidden />
                  {t('billing.recordPayment')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">{patient && <InvoiceDocument invoice={invoice} issuer={issuer} patient={patient} />}</div>

        <div className="no-print space-y-6">
          {patient && patientId && (
            <Card className="p-5 text-sm">
              <p className="text-slate-500">{t('billing.billedTo')}</p>
              <Link to={`/app/clients/${patientId}`} className="mt-1 block font-semibold text-brand-700 hover:underline">
                {fullName(patient)}
              </Link>
            </Card>
          )}
          <Card>
            <CardHeader title={t('billing.payments')} />
            {invoice.payments.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">{t('billing.noPayments')}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {invoice.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 tabular-nums">{money(p.amount)}</p>
                      <p className="text-slate-500">
                        {formatDay(p.date, i18n.language)} · {t(`billing.method.${p.method}`)}
                        {p.reference && ` · ${p.reference}`}
                      </p>
                      {typeof p.recordedBy === 'object' && p.recordedBy && (
                        <p className="text-xs text-slate-400">{t('billing.recordedBy', { name: fullName(p.recordedBy) })}</p>
                      )}
                    </div>
                    {canWrite && open && (
                      <button
                        type="button"
                        onClick={() => setRemoving(p)}
                        className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={t('billing.removePayment')}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {open && <PaymentModal open={paying} onClose={() => setPaying(false)} invoice={invoice} />}
      <InvoiceFormModal open={editing} onClose={() => setEditing(false)} invoice={invoice} />

      <Modal
        open={cancelling}
        onClose={() => setCancelling(false)}
        size="sm"
        title={t('billing.cancelInvoice')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelling(false)}>
              {t('common.back')}
            </Button>
            <Button
              variant="danger"
              loading={cancel.isPending}
              onClick={async () => {
                try {
                  await cancel.mutateAsync(reason);
                  setCancelling(false);
                } catch {
                  /* shown */
                }
              }}
            >
              {t('billing.cancelInvoice')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {cancel.isError && <Alert variant="error">{errorMessage(t, cancel.error)}</Alert>}
          <p className="text-sm text-slate-600">{t('billing.cancelText', { number: invoice.number })}</p>
          <TextArea label={t('appointments.reason')} optional maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        size="sm"
        title={t('billing.removePayment')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {t('common.back')}
            </Button>
            <Button
              variant="danger"
              loading={removePayment.isPending}
              onClick={async () => {
                try {
                  await removePayment.mutateAsync(removing!.id);
                  setRemoving(null);
                } catch {
                  /* shown */
                }
              }}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {removePayment.isError && (
          <Alert variant="error" className="mb-3">
            {errorMessage(t, removePayment.error)}
          </Alert>
        )}
        {removing && <p className="text-sm text-slate-600">{t('billing.removePaymentText', { amount: money(removing.amount) })}</p>}
      </Modal>
    </>
  );
}
