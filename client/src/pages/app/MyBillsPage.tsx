import { Receipt } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Card, PageHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { useMyInvoices } from '../../features/billing/api';
import { InvoiceList } from '../../features/billing/InvoiceList';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/money';

export function MyBillsPage() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, error } = useMyInvoices();

  if (isLoading) return <PageLoader />;
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  return (
    <>
      <PageHeader title={t('billing.myTitle')} description={t('billing.myIntro')} />
      <Card className="mb-6 flex items-center justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-slate-500">{t('billing.myBalance')}</p>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${data.balance > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
            {formatMoney(data.balance, i18n.language)}
          </p>
        </div>
        <p className="max-w-xs text-end text-xs text-slate-500">{t('billing.payAtClinic')}</p>
      </Card>
      <Card>
        {data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <Receipt className="size-10 text-slate-300" aria-hidden />
            <p className="text-sm text-slate-500">{t('billing.myEmpty')}</p>
          </div>
        ) : (
          <InvoiceList items={data.items} basePath="/app/bills" />
        )}
      </Card>
    </>
  );
}
