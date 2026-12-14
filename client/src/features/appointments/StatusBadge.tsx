import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';
import type { AppointmentStatus } from '../../lib/types';

const tones: Record<AppointmentStatus, 'amber' | 'green' | 'red' | 'gray' | 'brand'> = {
  requested: 'amber',
  confirmed: 'green',
  declined: 'red',
  cancelled: 'gray',
  completed: 'brand',
  no_show: 'red',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useTranslation();
  return <Badge tone={tones[status]}>{t(`appointments.status.${status}`)}</Badge>;
}
