import { CalendarCheck, CalendarX } from 'lucide-react';
import { DateTime } from 'luxon';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { PageLoader, Spinner } from '../../components/ui/Spinner';
import { TextArea } from '../../components/ui/TextArea';
import { useRequestAppointment } from '../../features/appointments/api';
import { useSettings, useSlots } from '../../features/schedule/api';
import { WeekNav } from '../../features/schedule/WeekNav';
import { cn } from '../../lib/cn';
import { fmtDateTime, fmtShortDay, fmtTime, weekDays, weekStart } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import type { Slot } from '../../lib/types';

export function BookPage() {
  const { t, i18n } = useTranslation();
  const { data: settings, isLoading: loadingSettings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const today = DateTime.now().setZone(tz);
  const [start, setStart] = useState(() => weekStart(DateTime.now().setZone(tz)));
  const days = useMemo(() => weekDays(start), [start]);
  const from = days[0]!.toISODate()!;
  const to = days[6]!.toISODate()!;
  const { data, isLoading, isError, error } = useSlots(from, to);
  const request = useRequestAppointment();
  const [selected, setSelected] = useState<Slot | null>(null);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<Slot | null>(null);

  if (loadingSettings) return <PageLoader />;

  const lastBookable = today.plus({ days: settings?.bookingWindowDays ?? 60 });
  const byDate = new Map<string, Slot[]>();
  for (const s of data?.slots ?? []) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);

  const submit = async () => {
    if (!selected) return;
    try {
      await request.mutateAsync({ start: selected.start, note: note.trim() || undefined });
      setDone(selected);
      setSelected(null);
      setNote('');
    } catch {
      /* shown in the modal */
    }
  };

  return (
    <>
      <PageHeader
        title={t('booking.title')}
        description={t('booking.intro')}
        actions={
          <Link to="/app/appointments" className="text-sm font-medium text-brand-700 hover:underline">
            {t('booking.myAppointments')}
          </Link>
        }
      />

      {done && (
        <Alert variant="success" className="mb-4">
          {t('booking.requestSent', { when: fmtDateTime(done.start, tz, i18n.language) })}
        </Alert>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <WeekNav start={start} onChange={setStart} canGoBack={start > weekStart(today)} canGoForward={start.plus({ weeks: 1 }) <= lastBookable} />
          <div className="flex flex-wrap gap-3 text-xs text-slate-500" aria-hidden>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-brand-100 ring-1 ring-brand-300" />{t('booking.legendFree')}</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-slate-100 ring-1 ring-slate-200" />{t('booking.legendFull')}</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-amber-100 ring-1 ring-amber-300" />{t('booking.legendMine')}</span>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center p-12 text-brand-700"><Spinner className="size-6" label={t('common.loading')} /></div>
        ) : isError ? (
          <div className="p-4"><Alert variant="error">{errorMessage(t, error)}</Alert></div>
        ) : (
          <div className="grid divide-y divide-slate-100 md:grid-cols-7 md:divide-x md:divide-y-0 rtl:md:divide-x-reverse">
            {days.map((day) => {
              const date = day.toISODate()!;
              const slots = byDate.get(date) ?? [];
              const { weekday, day: dayLabel } = fmtShortDay(day, i18n.language);
              const isToday = date === today.toISODate();
              return (
                <section key={date} className="p-3" aria-label={`${weekday} ${dayLabel}`}>
                  <h3 className={cn('mb-2 text-center text-sm', isToday ? 'font-bold text-brand-700' : 'font-medium text-slate-700')}>
                    <span className="capitalize">{weekday}</span> <span className="text-slate-500">{dayLabel}</span>
                  </h3>
                  {slots.length === 0 ? (
                    <p className="py-2 text-center text-xs text-slate-400">{t('booking.noSlots')}</p>
                  ) : (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-1">
                      {slots.map((s) => {
                        const full = s.available === 0;
                        const mine = s.mine;
                        return (
                          <li key={s.start}>
                            <button
                              type="button"
                              disabled={full || Boolean(mine)}
                              onClick={() => {
                                request.reset();
                                setSelected(s);
                              }}
                              className={cn(
                                'w-full rounded-lg px-2 py-2 text-center ring-1 transition',
                                mine
                                  ? 'cursor-default bg-amber-50 text-amber-900 ring-amber-300'
                                  : full
                                    ? 'cursor-not-allowed bg-slate-50 text-slate-400 ring-slate-200'
                                    : 'bg-brand-50 text-brand-900 ring-brand-200 hover:bg-brand-100 hover:ring-brand-400',
                              )}
                              aria-label={`${fmtTime(s.start, tz, i18n.language)}, ${
                                mine ? t(`appointments.status.${mine.status}`) : full ? t('booking.full') : t('booking.seatsLeft', { count: s.available })
                              }`}
                            >
                              <span className="block text-sm font-semibold">{fmtTime(s.start, tz, i18n.language)}</span>
                              <span className="block text-[11px]">
                                {mine ? t(`appointments.status.${mine.status}`) : full ? t('booking.full') : t('booking.seatsLeft', { count: s.available })}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
        {!isLoading && data && data.slots.length === 0 && (
          <div className="flex items-center justify-center gap-2 border-t border-slate-100 p-6 text-sm text-slate-500">
            <CalendarX className="size-4" aria-hidden />
            {t('booking.noSlotsThisWeek')}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={t('booking.confirmTitle')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>{t('common.cancel')}</Button>
            <Button onClick={submit} loading={request.isPending}>
              <CalendarCheck className="size-4" aria-hidden />
              {t('booking.send')}
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            {request.isError && <Alert variant="error">{errorMessage(t, request.error)}</Alert>}
            <p className="text-sm text-slate-700">
              {t('booking.confirmText', { when: fmtDateTime(selected.start, tz, i18n.language) })}
            </p>
            <TextArea label={t('booking.note')} optional maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} hint={t('booking.noteHint')} />
          </div>
        )}
      </Modal>
    </>
  );
}
