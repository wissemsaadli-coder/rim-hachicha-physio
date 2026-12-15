import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { fmtDateTime } from '../../lib/datetime';
import type { AppNotification, NotificationType, Role } from '../../lib/types';
import { useSettings } from '../schedule/api';

/** Text and destination of a notification, shared by the bell, pop-ups and system alerts. */
export function useDescribeNotification() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data: settings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';
  return (n: Pick<AppNotification, 'type' | 'data'>) => ({
    text: t(`notifications.${n.type}`, {
      name: n.data.patientName ?? '',
      when: n.data.start ? fmtDateTime(n.data.start, tz, i18n.language) : '',
    }),
    link: user?.role === 'client' ? '/app/appointments' : '/app/agenda',
  });
}

/** The kinds of notification a person can receive, so the settings only list those. */
export function notificationTypesFor(role: Role, canManageAppointments: boolean): NotificationType[] {
  if (role === 'client') return ['appointment.approved', 'appointment.declined', 'appointment.booked', 'appointment.cancelled_by_clinic'];
  return canManageAppointments ? ['appointment.requested', 'appointment.cancelled_by_patient'] : [];
}
