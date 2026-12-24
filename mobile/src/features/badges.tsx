import type { AppointmentStatus, InvoiceStatus, PlanStatus } from '@shared/types';
import { useTranslation } from 'react-i18next';
import { Badge, type Tone } from '@/ui/layout';

const appointment: Record<AppointmentStatus, Tone> = { requested: 'amber', confirmed: 'green', declined: 'red', cancelled: 'gray', completed: 'brand', no_show: 'red' };
const invoice: Record<InvoiceStatus, Tone> = { unpaid: 'red', partially_paid: 'amber', paid: 'green', cancelled: 'gray' };
const plan: Record<PlanStatus, Tone> = { active: 'green', paused: 'amber', completed: 'brand', cancelled: 'gray' };

export function AppointmentBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useTranslation();
  return <Badge tone={appointment[status]}>{t(`appointments.status.${status}`)}</Badge>;
}

export function InvoiceBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useTranslation();
  return <Badge tone={invoice[status]}>{t(`billing.status.${status}`)}</Badge>;
}

export function PlanBadge({ status }: { status: PlanStatus }) {
  const { t } = useTranslation();
  return <Badge tone={plan[status]}>{t(`treatment.planStatus.${status}`)}</Badge>;
}
