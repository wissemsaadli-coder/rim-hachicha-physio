import { fmtDateTime, fmtTime } from '@shared/datetime';
import type { Slot } from '@shared/types';
import { DateTime } from 'luxon';
import { CalendarX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useClock, useRequestAppointment, useSettings, useSlots } from '@/features/data';
import { WeekStrip } from '@/features/WeekStrip';
import { errorMessage } from '@/lib/errors';
import { useBrand } from '@/session/ClinicContext';
import { Button, Field } from '@/ui/controls';
import { Alert, Empty, Loaded, Loading, Screen, Sheet } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

export default function Book() {
  const { data: settings, isLoading } = useSettings();
  // The calendar starts on today in the clinic's time zone, so that must be known first.
  if (isLoading) return <Loading />;
  return <Calendar tz={settings?.timezone ?? 'Africa/Tunis'} windowDays={settings?.bookingWindowDays ?? 60} />;
}

function Calendar({ tz, windowDays }: { tz: string; windowDays: number }) {
  const { t } = useTranslation();
  const { lang } = useClock();
  const { colors } = useBrand();
  const today = DateTime.now().setZone(tz).toISODate()!;
  const last = DateTime.now().setZone(tz).plus({ days: windowDays }).toISODate()!;
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState<Slot | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<Slot | null>(null);
  const request = useRequestAppointment();

  // This week and the next, so the first free slot can be offered when the day is full.
  const monday = DateTime.fromISO(date, { zone: tz }).startOf('week');
  const query = useSlots(monday.toISODate()!, monday.plus({ days: 13 }).toISODate()!);
  const free = useMemo(() => (query.data ?? []).filter((s) => s.available > 0 && !s.mine), [query.data]);
  const nextFree = free.find((s) => s.date > date && s.date <= last);

  const submit = async () => {
    if (!selected) return;
    try {
      await request.mutateAsync({ start: selected.start, note: note.trim() || undefined });
      setSent(selected);
      setSelected(null);
      setNote('');
    } catch {
      /* shown in the sheet */
    }
  };

  return (
    <>
      <Screen top={<WeekStrip date={date} onChange={setDate} marked={new Set(free.map((s) => s.date))} min={today} max={last} />}>
        {sent ? <Alert tone="success">{t('booking.requestSent', { when: fmtDateTime(sent.start, tz, lang) })}</Alert> : null}
        <Loaded query={query}>
          {(slots) => {
            const day = slots.filter((s) => s.date === date);
            return (
              <>
                {day.length === 0 ? <Empty icon={CalendarX} text={t('app.noSlotsDay')} /> : null}
                <View style={styles.grid}>
                  {day.map((s) => {
                    const off = s.available === 0 || Boolean(s.mine);
                    const state = s.mine ? t(`appointments.status.${s.mine.status}`) : s.available === 0 ? t('booking.full') : t('booking.seatsLeft', { count: s.available });
                    const look = s.mine
                      ? { bg: C.amberBg, line: C.amberLine, fg: C.amber }
                      : off
                        ? { bg: C.soft, line: C.line, fg: C.muted }
                        : { bg: colors[50], line: colors[200], fg: colors[900] };
                    return (
                      <Pressable
                        key={s.start}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: off }}
                        accessibilityLabel={`${fmtTime(s.start, tz, lang)}, ${state}`}
                        disabled={off}
                        onPress={() => {
                          request.reset();
                          setSent(null);
                          setSelected(s);
                        }}
                        style={({ pressed }) => [styles.slot, { backgroundColor: look.bg, borderColor: look.line, opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Txt variant="heading" center color={look.fg}>
                          {fmtTime(s.start, tz, lang)}
                        </Txt>
                        <Txt variant="small" center color={look.fg}>
                          {state}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>
                {!free.some((s) => s.date === date) && nextFree ? (
                  <Button variant="secondary" title={t('app.nextFree', { when: fmtDateTime(nextFree.start, tz, lang) })} onPress={() => setDate(nextFree.date)} />
                ) : null}
              </>
            );
          }}
        </Loaded>
        <Txt variant="small" center>
          {t('booking.intro')}
        </Txt>
      </Screen>

      <Sheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={t('booking.confirmTitle')}
        footer={<Button title={t('booking.send')} loading={request.isPending} onPress={() => void submit()} />}
      >
        {request.isError ? <Alert tone="error">{errorMessage(t, request.error)}</Alert> : null}
        {selected ? <Txt>{t('booking.confirmText', { when: fmtDateTime(selected.start, tz, lang) })}</Txt> : null}
        <Field label={t('booking.note')} hint={t('booking.noteHint')} optional multiline maxLength={500} value={note} onChangeText={setNote} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { flexGrow: 1, flexBasis: '30%', minWidth: 96, minHeight: 64, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', padding: 6 },
});
