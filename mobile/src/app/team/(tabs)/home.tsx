import { fmtDay } from '@shared/datetime';
import type { Appointment } from '@shared/types';
import { DateTime } from 'luxon';
import { Check, Sun } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppointmentRow, AppointmentSheet } from '@/features/appointments';
import { useAppointmentAction, useAppointments, useClock, usePendingRequests } from '@/features/data';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/session/AuthContext';
import { Button, ButtonRow } from '@/ui/controls';
import { Alert, Card, Empty, Loaded, Rows, Screen, SectionTitle } from '@/ui/layout';
import { Txt, capitalize } from '@/ui/Txt';

/** The day at a glance: requests waiting for an answer, then today's patients. */
export default function Today() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const { tz, lang } = useClock();
  const allowed = can('appointments.read');
  const now = DateTime.now().setZone(tz);
  const today = now.toISODate()!;
  const pending = usePendingRequests(allowed);
  const appointments = useAppointments(today, today, allowed);
  const action = useAppointmentAction();
  const [open, setOpen] = useState<{ appointment: Appointment; declining?: boolean } | null>(null);
  if (!user) return null;

  return (
    <>
      <Screen>
        <View>
          <Txt variant="title">{t('dashboard.welcome', { name: user.firstName })}</Txt>
          <Txt>{capitalize(fmtDay(now, lang))}</Txt>
        </View>
        {!allowed ? <Alert tone="info">{can('patients.read') || can('billing.read') ? t('stats.limitedAccess') : t('app.noWork')}</Alert> : null}
        {action.isError ? <Alert tone="error">{errorMessage(t, action.error)}</Alert> : null}

        {pending.data?.length ? (
          <>
            <SectionTitle>{t('agenda.pendingTitle', { count: pending.data.length })}</SectionTitle>
            <Card flush style={{ borderColor: '#fcd34d' }}>
              <Rows>
                {pending.data.map((a) => (
                  <View key={a.id}>
                    <AppointmentRow appointment={a} withDate onPress={() => setOpen({ appointment: a })} />
                    {can('appointments.write') ? (
                      <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
                        <ButtonRow>
                          <Button grow small variant="secondary" title={t('agenda.decline')} onPress={() => setOpen({ appointment: a, declining: true })} />
                          <Button
                            grow
                            small
                            icon={Check}
                            title={t('agenda.approve')}
                            disabled={action.isPending}
                            loading={action.isPending && action.variables.id === a.id}
                            onPress={() => action.mutate({ id: a.id, action: 'approve' })}
                          />
                        </ButtonRow>
                      </View>
                    ) : null}
                  </View>
                ))}
              </Rows>
            </Card>
          </>
        ) : null}

        {allowed ? (
          <>
            <SectionTitle>{t('stats.today')}</SectionTitle>
            <Loaded query={appointments}>
              {(items) => {
                const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
                if (!sorted.length) return <Empty icon={Sun} text={t('stats.todayEmpty')} />;
                return (
                  <Card flush>
                    <Rows>
                      {sorted.map((a) => (
                        <AppointmentRow key={a.id} appointment={a} onPress={() => setOpen({ appointment: a })} />
                      ))}
                    </Rows>
                  </Card>
                );
              }}
            </Loaded>
          </>
        ) : null}
      </Screen>
      {open ? <AppointmentSheet key={open.appointment.id} {...open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
