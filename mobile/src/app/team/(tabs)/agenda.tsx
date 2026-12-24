import { fmtTime, inZone } from '@shared/datetime';
import type { Appointment, Slot } from '@shared/types';
import { DateTime } from 'luxon';
import { CalendarX, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppointmentRow, AppointmentSheet, BookSheet } from '@/features/appointments';
import { useAppointments, useClock, useSettings, useSlots } from '@/features/data';
import { WeekStrip } from '@/features/WeekStrip';
import { useAuth } from '@/session/AuthContext';
import { Button } from '@/ui/controls';
import { Badge, Card, Empty, Loaded, Loading, Rows, Screen, SectionTitle } from '@/ui/layout';
import { Txt, ltr } from '@/ui/Txt';

export default function Agenda() {
  const { data: settings, isLoading } = useSettings();
  if (isLoading) return <Loading />;
  return <DayAgenda tz={settings?.timezone ?? 'Africa/Tunis'} />;
}

function DayAgenda({ tz }: { tz: string }) {
  const { t } = useTranslation();
  const { lang } = useClock();
  const { can } = useAuth();
  const [date, setDate] = useState(() => DateTime.now().setZone(tz).toISODate()!);
  const [open, setOpen] = useState<Appointment | null>(null);
  const [booking, setBooking] = useState<Slot | null>(null);
  const monday = DateTime.fromISO(date, { zone: tz }).startOf('week');
  const from = monday.toISODate()!;
  const to = monday.plus({ days: 6 }).toISODate()!;
  const slots = useSlots(from, to);
  const appointments = useAppointments(from, to);
  const dayOf = (a: Appointment) => inZone(a.start, tz, 'en').toISODate()!;
  const marked = useMemo(() => new Set((appointments.data ?? []).map((a) => inZone(a.start, tz, 'en').toISODate()!)), [appointments.data, tz]);
  const canBook = can('appointments.write') && can('patients.read');

  return (
    <>
      <Screen top={<WeekStrip date={date} onChange={setDate} marked={marked} />}>
        <Loaded query={slots}>
          {(allSlots) => (
            <Loaded query={appointments}>
              {(all) => {
                const day = allSlots.filter((s) => s.date === date);
                const booked = all.filter((a) => dayOf(a) === date);
                const time = (iso: string) => new Date(iso).getTime();
                const at = new Set(day.map((s) => time(s.start)));
                const loose = booked.filter((a) => !at.has(time(a.start)));
                if (!day.length && !loose.length) return <Empty icon={CalendarX} text={t('agenda.closed')} />;
                return (
                  <>
                    {day.map((s) => {
                      const here = booked.filter((a) => time(a.start) === time(s.start));
                      const canAdd = canBook && s.available > 0 && time(s.start) > Date.now();
                      return (
                        <Card key={s.start} flush>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 52 }}>
                            <Txt variant="heading">{fmtTime(s.start, tz, lang)}</Txt>
                            <Badge tone={s.available === 0 ? 'red' : 'gray'}>{ltr(`${s.booked}/${s.capacity}`)}</Badge>
                            <View style={{ flex: 1 }} />
                            {canAdd ? <Button small variant="plain" icon={Plus} title={t('agenda.add')} onPress={() => setBooking(s)} /> : null}
                          </View>
                          <Rows>
                            {here.map((a) => (
                              <AppointmentRow key={a.id} appointment={a} onPress={() => setOpen(a)} />
                            ))}
                          </Rows>
                        </Card>
                      );
                    })}
                    {loose.length > 0 ? (
                      <>
                        <SectionTitle>{t('agenda.outsideSchedule')}</SectionTitle>
                        <Card flush>
                          <Rows>
                            {loose.map((a) => (
                              <AppointmentRow key={a.id} appointment={a} onPress={() => setOpen(a)} />
                            ))}
                          </Rows>
                        </Card>
                      </>
                    ) : null}
                  </>
                );
              }}
            </Loaded>
          )}
        </Loaded>
      </Screen>
      {open ? <AppointmentSheet key={open.id} appointment={open} onClose={() => setOpen(null)} /> : null}
      {booking ? <BookSheet slot={booking} onClose={() => setBooking(null)} /> : null}
    </>
  );
}
