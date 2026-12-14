import { ArrowLeft, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageLoader } from '../../components/ui/Spinner';
import { useMyInvoice } from '../../features/billing/api';
import { InvoiceDocument } from '../../features/billing/InvoiceDocument';
import { errorMessage } from '../../lib/errors';

export function MyInvoicePage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { data, isLoading, isError, error } = useMyInvoice(id);

  if (isLoading) return <PageLoader />;
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <Link to="/app/bills" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
          {t('billing.myTitle')}
        </Link>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden />
          {t('billing.print')}
        </Button>
      </div>
      <InvoiceDocument invoice={data.invoice} issuer={data.issuer} patient={data.patient} />
    </div>
  );
}
