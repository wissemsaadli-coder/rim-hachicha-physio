import { ChevronLeft, ChevronRight, Plus, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { useInvoices } from '../../features/billing/api';
import { ClinicDetailsModal } from '../../features/billing/ClinicDetailsModal';
import { InvoiceFormModal } from '../../features/billing/InvoiceFormModal';
import { InvoiceList } from '../../features/billing/InvoiceList';
import { useSettings } from '../../features/schedule/api';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/money';
import type { InvoiceStatus } from '../../lib/types';

const STATUSES: InvoiceStatus[] = ['unpaid', 'partially_paid', 'paid', 'cancelled'];
const filterClass = 'h-10 rounded-lg border-0 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600';

function Total({ label, value, tone = 'text-slate-900' }: { label: string; value?: number; tone?: string }) {
  const { i18n } = useTranslation();
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value === undefined ? '…' : formatMoney(value, i18n.language)}</p>
    </Card>
  );
}

export function BillingPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const { data: settings } = useSettings();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data, isLoading, isFetching, isError, error } = useInvoices({ page, limit: 20, status, from: from || undefined, to: to || undefined });
  const canWrite = can('billing.write');

  return (
    <>
      <PageHeader
        title={t('billing.title')}
        description={t('billing.intro')}
        actions={
          canWrite && (
            <>
              <Button variant="secondary" onClick={() => setSettingsOpen(true)} disabled={!settings}>
                <Settings2 className="size-4" aria-hidden />
                {t('billing.settings')}
              </Button>
              <Button onClick={() => setFormOpen(true)}>
                <Plus className="size-4" aria-hidden />
                {t('billing.newInvoice')}
              </Button>
            </>
          )
        }
      />

      {canWrite && settings && !settings.defaultSessionPrice && (
        <Alert variant="info" className="mb-6">
          {t('billing.setPriceTip')}{' '}
          <button type="button" className="font-medium underline" onClick={() => setSettingsOpen(true)}>
            {t('billing.settings')}
          </button>
        </Alert>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Total label={t('billing.totalInvoiced')} value={data?.totals.invoiced} />
        <Total label={t('billing.totalPaid')} value={data?.totals.paid} tone="text-emerald-700" />
        <Total label={t('billing.totalBalance')} value={data?.totals.balance} tone="text-red-700" />
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4 sm:px-6">
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('billing.statusLabel')}
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as InvoiceStatus | '');
                setPage(1);
              }}
              className={filterClass}
            >
              <option value="">{t('common.all')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`billing.status.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('billing.from')}
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className={filterClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            {t('billing.to')}
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className={filterClass}
            />
          </label>
          {(status || from || to) && (
            <Button
              variant="ghost"
              size="sm"
              className="mb-1"
              onClick={() => {
                setStatus('');
                setFrom('');
                setTo('');
                setPage(1);
              }}
            >
              {t('billing.clearFilters')}
            </Button>
          )}
          {isFetching && !isLoading && <Spinner className="mb-3 size-4 text-slate-400" />}
        </div>

        {isLoading ? (
          <div className="flex justify-center p-10 text-brand-700">
            <Spinner className="size-6" label={t('common.loading')} />
          </div>
        ) : isError ? (
          <div className="p-4">
            <Alert variant="error">{errorMessage(t, error)}</Alert>
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">{status || from || to ? t('common.noResults') : t('billing.empty')}</p>
        ) : (
          <InvoiceList items={data?.items ?? []} basePath="/app/billing" showPatient />
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm sm:px-6">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden />
              {t('common.previous')}
            </Button>
            <span className="text-slate-500">{t('common.pageOf', { page: data.page, pages: data.pages })}</span>
            <Button variant="secondary" size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
              {t('common.next')}
              <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden />
            </Button>
          </div>
        )}
      </Card>

      <InvoiceFormModal open={formOpen} onClose={() => setFormOpen(false)} onSaved={(inv) => navigate(`/app/billing/${inv.id}`)} />
      {settings && <ClinicDetailsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} />}
    </>
  );
}
