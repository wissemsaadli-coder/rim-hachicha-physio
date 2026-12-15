import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';
import type { InvoiceStatus } from '../../lib/types';

const tone = { unpaid: 'red', partially_paid: 'amber', paid: 'green', cancelled: 'gray' } as const;

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useTranslation();
  return <Badge tone={tone[status]}>{t(`billing.status.${status}`)}</Badge>;
}
