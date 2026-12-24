import { fmtDateTime, fmtTime, inZone } from '@shared/datetime';
import type { Appointment } from '@shared/types';
import { useRouter } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppointmentBadge } from '@/features/badges';
import { useAppointmentAction, useClock, useMyAppointments, useSettings } from '@/features/data';
import { errorMessage } from '@/lib/errors';
import { Button, Field, Segments } from '@/ui/controls';
import { Alert, Card, Empty, Loaded, Screen, Sheet } from '@/ui/layout';
import { Txt, capitalize, ltr, own } from '@/ui/Txt';

export default function MyAppointments() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tz, lang } = useClock();
  const { data: settings } = useSettings();
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const query = useMyAppointments(scope);
  const action = useAppointmentAction();
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [reason, setReason] = useState('');

  const cancel = async () => {
    if (!cancelling) return;
    try {
      await action.mutateAsync({ id: cancelling.id, action: 'cancel', reason: reason.trim() || undefined });
      setCancelling(null);
    } catch {
      /* shown in the sheet */
    }
  };

  return (
    <>
      <Screen>
        <Segments
          options={[
            { value: 'upcoming', label: t('appointments.upcoming') },
            { value: 'past', label: t('appointments.past') },
          ]}
          value={scope}
          onChange={setScope}
        />
        <Loaded query={query}>
          {(items) =>
            items.length === 0 ? (
              <Empty icon={CalendarDays} text={scope === 'upcoming' ? t('appointments.noneUpcoming') : t('appointments.nonePast')}>
                {scope === 'upcoming' ? <Button title={t('booking.title')} onPress={() => router.navigate('/patient/book')} /> : null}
              </Empty>
            ) : (
              items.map((a) => (
                <Card key={a.id}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Txt variant="strong">{capitalize(inZone(a.start, tz, lang).toLocaleString({ weekday: 'long', day: 'numeric', month: 'long' }))}</Txt>
                      <Txt>{ltr(`${fmtTime(a.start, tz, lang)} – ${fmtTime(a.end, tz, lang)}`)}</Txt>
                    </View>
                    <AppointmentBadge status={a.status} />
                  </View>
                  {a.decisionReason ? <Txt variant="small">« {own(a.decisionReason)} »</Txt> : null}
                  {scope === 'upcoming' && (a.status === 'requested' || a.status === 'confirmed') ? (
                    <Button
                      small
                      variant="secondary"
                      title={a.status === 'requested' ? t('appointments.withdraw') : t('appointments.cancel')}
                      onPress={() => {
                        action.reset();
                        setReason('');
                        setCancelling(a);
                      }}
                    />
                  ) : null}
                </Card>
              ))
            )
          }
        </Loaded>
        {settings && scope === 'upcoming' ? <Txt variant="small">{t('appointments.cancelPolicy', { hours: settings.minCancelNoticeHours })}</Txt> : null}
      </Screen>

      <Sheet
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title={t('appointments.cancelTitle')}
        footer={<Button variant="danger" title={t('appointments.confirmCancel')} loading={action.isPending} onPress={() => void cancel()} />}
      >
        {action.isError ? <Alert tone="error">{errorMessage(t, action.error)}</Alert> : null}
        {cancelling ? <Txt>{t('appointments.cancelText', { when: fmtDateTime(cancelling.start, tz, lang) })}</Txt> : null}
        <Field label={t('appointments.reason')} optional maxLength={300} value={reason} onChangeText={setReason} />
      </Sheet>
    </>
  );
}
