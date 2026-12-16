import { CalendarClock, Check, Plus, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { PageLoader, Spinner } from '../../components/ui/Spinner';
import { useAppointmentAction, useAppointments, usePendingRequests } from '../../features/appointments/api';
import { AppointmentModal, patientOf } from '../../features/appointments/AppointmentModal';
import { BookModal } from '../../features/appointments/BookModal';
import { useSettings, useSlots } from '../../features/schedule/api';
import { WeekNav } from '../../features/schedule/WeekNav';
import { cn } from '../../lib/cn';
import { fmtDateTime, fmtShortDay, fmtTime, inZone, weekDays, weekStart } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import type { Appointment, Slot } from '../../lib/types';

const statusDot: Record<string, string> = {
  requested: 'bg-amber-500',
  confirmed: 'bg-emerald-500',
  completed: 'bg-brand-600',
  no_show: 'bg-red-500',
};

function PendingRequests({ tz, onOpen }: { tz: string; onOpen: (a: Appointment) => void }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { data } = usePendingRequests();
  const action = useAppointmentAction();
  if (!data?.length) return null;
  return (
    <Card className="mb-6 ring-amber-200">
      <CardHeader title={t('agenda.pendingTitle', { count: data.length })} description={t('agenda.pendingIntro')} />
      {action.isError && <div className="px-5 pt-3"><Alert variant="error">{errorMessage(t, action.error)}</Alert></div>}
      <ul className="divide-y divide-slate-100">
        {data.map((a) => {
          const p = patientOf(a);
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <button type="button" onClick={() => onOpen(a)} className="min-w-0 flex-1 basis-full text-start sm:basis-0">
                <p className="font-medium text-slate-900">{p ? `${p.firstName} ${p.lastName}` : '—'}</p>
                <p className="text-sm text-slate-500 first-letter:uppercase">{fmtDateTime(a.start, tz, i18n.language)}</p>
                {a.patientNote && <p className="mt-0.5 truncate text-xs text-slate-500">« {a.patientNote} »</p>}
              </button>
              {can('appointments.write') && (
                <div className="ms-auto flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => onOpen(a)} aria-label={t('agenda.decline')}>
                    <X className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{t('agenda.decline')}</span>
                  </Button>
                  <Button size="sm" onClick={() => action.mutate({ id: a.id, action: 'approve' })} loading={action.isPending && action.variables?.id === a.id}>
                    <Check className="size-4" aria-hidden />
                    {t('agenda.approve')}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function AgendaPage() {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { data: settings, isLoading: loadingSettings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const [start, setStart] = useState(() => weekStart(DateTime.now().setZone(tz)));
  const days = useMemo(() => weekDays(start), [start]);
  const from = days[0]!.toISODate()!;
  const to = days[6]!.toISODate()!;
  const slotsQ = useSlots(from, to);
  const apptsQ = useAppointments(from, to);
  const [openAppt, setOpenAppt] = useState<Appointment | null>(null);
  const [bookSlot, setBookSlot] = useState<Slot | null | undefined>(undefined);
  const canWrite = can('appointments.write');

  const grouped = useMemo(() => {
    const byDay = new Map<string, { slots: Slot[]; appts: Map<string, Appointment[]>; loose: Appointment[] }>();
    for (const d of days) byDay.set(d.toISODate()!, { slots: [], appts: new Map(), loose: [] });
    for (const s of slotsQ.data?.slots ?? []) byDay.get(s.date)?.slots.push(s);
    for (const a of apptsQ.data ?? []) {
      const date = inZone(a.start, tz, 'en').toISODate()!;
      const day = byDay.get(date);
      if (!day) continue;
      const key = new Date(a.start).toISOString();
      if (day.slots.some((s) => s.start === key)) day.appts.set(key, [...(day.appts.get(key) ?? []), a]);
      else day.loose.push(a);
    }
    return byDay;
  }, [days, slotsQ.data, apptsQ.data, tz]);

  if (loadingSettings) return <PageLoader />;
  const today = DateTime.now().setZone(tz).toISODate();

  return (
    <>
      <PageHeader
        title={t('agenda.title')}
        description={t('agenda.intro')}
        actions={
          canWrite && (
            <Button variant="secondary" onClick={() => setBookSlot(null)}>
              <CalendarClock className="size-4" aria-hidden />
              {t('agenda.bookCustom')}
            </Button>
          )
        }
      />

      <PendingRequests tz={tz} onOpen={setOpenAppt} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <WeekNav start={start} onChange={setStart} />
          <Button variant="ghost" size="sm" onClick={() => setStart(weekStart(DateTime.now().setZone(tz)))}>{t('schedule.today')}</Button>
        </div>
        {slotsQ.isLoading || apptsQ.isLoading ? (
          <div className="flex justify-center p-12 text-brand-700"><Spinner className="size-6" label={t('common.loading')} /></div>
        ) : slotsQ.isError || apptsQ.isError ? (
          <div className="p-4"><Alert variant="error">{errorMessage(t, slotsQ.error ?? apptsQ.error)}</Alert></div>
        ) : (
          <div className="grid divide-y divide-slate-100 lg:grid-cols-7 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
            {days.map((day) => {
              const date = day.toISODate()!;
              const g = grouped.get(date)!;
              const { weekday, day: label } = fmtShortDay(day, i18n.language);
              const empty = g.slots.length === 0 && g.loose.length === 0;
              return (
                <section key={date} className={cn('min-h-24 p-2', date === today && 'bg-brand-50/40')} aria-label={`${weekday} ${label}`}>
                  <h3 className={cn('mb-2 text-center text-sm', date === today ? 'font-bold text-brand-700' : 'font-medium text-slate-700')}>
                    <span className="capitalize">{weekday}</span> <span className="text-slate-500">{label}</span>
                  </h3>
                  {empty && <p className="text-center text-xs text-slate-500">{t('agenda.closed')}</p>}
                  <ul className="space-y-2">
                    {g.slots.map((s) => {
                      const appts = g.appts.get(s.start) ?? [];
                      return (
                        <li key={s.start} className="rounded-lg bg-white p-2 ring-1 ring-slate-200">
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">{fmtTime(s.start, tz, i18n.language)}</span>
                            <span className={cn('rounded px-1.5 font-medium', s.available === 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600')}>
                              {s.booked}/{s.capacity}
                            </span>
                          </div>
                          <ul className="space-y-1">
                            {appts.map((a) => {
                              const p = patientOf(a);
                              return (
                                <li key={a.id}>
                                  <button type="button" onClick={() => setOpenAppt(a)} className="flex min-h-8 w-full items-center gap-1.5 rounded px-1 py-1 text-start text-sm hover:bg-slate-50 sm:min-h-0 sm:py-0.5 sm:text-xs">
                                    <span className={cn('size-2 shrink-0 rounded-full', statusDot[a.status])} aria-hidden />
                                    <span className="truncate">{p ? `${p.firstName} ${p.lastName}` : '—'}</span>
                                    <span className="sr-only">({t(`appointments.status.${a.status}`)})</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                          {canWrite && s.available > 0 && (
                            <button type="button" onClick={() => setBookSlot(s)} className="mt-1 flex min-h-8 w-full items-center justify-center gap-1 rounded py-1 text-sm font-medium text-brand-700 hover:bg-brand-50 sm:min-h-0 sm:py-0.5 sm:text-xs">
                              <Plus className="size-3" aria-hidden />
                              {t('agenda.add')}
                            </button>
                          )}
                        </li>
                      );
                    })}
                    {g.loose.map((a) => {
                      const p = patientOf(a);
                      return (
                        <li key={a.id}>
                          <button type="button" onClick={() => setOpenAppt(a)} className="w-full rounded-lg bg-violet-50 p-2 text-start text-xs ring-1 ring-violet-200 hover:bg-violet-100">
                            <span className="block font-semibold text-violet-900">{fmtTime(a.start, tz, i18n.language)} · {t('agenda.outsideSchedule')}</span>
                            <span className="block truncate text-violet-800">{p ? `${p.firstName} ${p.lastName}` : '—'}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-4 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          {(['requested', 'confirmed', 'completed', 'no_show'] as const).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', statusDot[s])} aria-hidden />
              {t(`appointments.status.${s}`)}
            </span>
          ))}
        </div>
      </Card>

      <AppointmentModal appointment={openAppt} onClose={() => setOpenAppt(null)} timezone={tz} />
      <BookModal
        open={bookSlot !== undefined}
        onClose={() => setBookSlot(undefined)}
        slot={bookSlot ?? null}
        timezone={tz}
        defaultDuration={settings?.sessionDurationMinutes ?? 60}
      />
    </>
  );
}
