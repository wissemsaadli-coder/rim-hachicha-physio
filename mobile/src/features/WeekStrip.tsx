import { fmtDay, fmtShortDay, weekDays, weekStart } from '@shared/datetime';
import { DateTime } from 'luxon';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useBrand } from '@/session/ClinicContext';
import { IconButton } from '@/ui/controls';
import { C } from '@/ui/theme';
import { Txt, capitalize } from '@/ui/Txt';
import { useClock } from './data';

interface Props {
  /** ISO date, in the clinic's time zone. */
  date: string;
  onChange: (date: string) => void;
  /** Days with something to see get a dot. */
  marked: Set<string>;
  min?: string;
  max?: string;
}

/** The seven days of a week, one of them chosen, with arrows to the weeks around. */
export function WeekStrip({ date, onChange, marked, min, max }: Props) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  const { tz, lang } = useClock();
  const day = DateTime.fromISO(date, { zone: tz });
  const days = weekDays(weekStart(day));
  const today = DateTime.now().setZone(tz).toISODate();
  const clamp = (iso: string) => (min && iso < min ? min : max && iso > max ? max : iso);
  const first = days[0]!.toISODate()!;
  const last = days[6]!.toISODate()!;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <IconButton icon={ChevronLeft} flip label={t('schedule.previousWeek')} disabled={Boolean(min && first <= min)} onPress={() => onChange(clamp(day.minus({ weeks: 1 }).toISODate()!))} />
        <Txt variant="strong" center style={{ flex: 1 }} accessibilityLiveRegion="polite">
          {capitalize(fmtDay(day, lang))}
        </Txt>
        <IconButton icon={ChevronRight} flip label={t('schedule.nextWeek')} disabled={Boolean(max && last >= max)} onPress={() => onChange(clamp(day.plus({ weeks: 1 }).toISODate()!))} />
      </View>
      <View style={styles.days}>
        {days.map((d) => {
          const iso = d.toISODate()!;
          const on = iso === date;
          const off = Boolean((min && iso < min) || (max && iso > max));
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={fmtDay(d, lang)}
              accessibilityState={{ selected: on, disabled: off }}
              disabled={off}
              onPress={() => onChange(iso)}
              style={[styles.day, on && { backgroundColor: colors[700] }, off && { opacity: 0.35 }]}
            >
              <Txt variant="small" numberOfLines={1} maxFontSizeMultiplier={1.1} center color={on ? '#fff' : C.muted} style={{ fontSize: 11 }}>
                {fmtShortDay(d, lang).weekday.replace('.', '')}
              </Txt>
              <Txt variant="strong" maxFontSizeMultiplier={1.2} center color={on ? '#fff' : iso === today ? colors[700] : C.text}>
                {String(d.day)}
              </Txt>
              <View style={[styles.dot, marked.has(iso) && !off && { backgroundColor: on ? '#fff' : colors[600] }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 8, paddingHorizontal: 8 },
  head: { flexDirection: 'row', alignItems: 'center' },
  days: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minHeight: 58, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 1 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
