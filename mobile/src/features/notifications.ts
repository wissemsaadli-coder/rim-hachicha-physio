import { fmtDateTime } from '@shared/datetime';
import type { AppNotification, NotificationType, Role } from '@shared/types';
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/session/AuthContext';
import { useClock } from './data';

/** Text of a notification, and the screen it leads to. */
export function useDescribeNotification() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { tz, lang } = useClock();
  return (n: Pick<AppNotification, 'type' | 'data'>): { text: string; href: Href } => ({
    text: t(`notifications.${n.type}`, { name: n.data.patientName ?? '', when: n.data.start ? fmtDateTime(n.data.start, tz, lang) : '' }),
    href: user?.role === 'client' ? '/patient/appointments' : '/team/agenda',
  });
}

/** The kinds of notification a person can receive, so the settings only list those. */
export function notificationTypesFor(role: Role, managesAppointments: boolean): NotificationType[] {
  if (role === 'client') return ['appointment.approved', 'appointment.declined', 'appointment.booked', 'appointment.cancelled_by_clinic'];
  return managesAppointments ? ['appointment.requested', 'appointment.cancelled_by_patient'] : [];
}
