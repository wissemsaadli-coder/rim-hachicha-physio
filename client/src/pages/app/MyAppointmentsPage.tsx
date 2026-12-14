import { CalendarPlus, Clock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { TextArea } from '../../components/ui/TextArea';
import { useAppointmentAction, useMyAppointments } from '../../features/appointments/api';
import { StatusBadge } from '../../features/appointments/StatusBadge';
import { useSettings } from '../../features/schedule/api';
import { cn } from '../../lib/cn';
import { fmtDateTime, fmtTime, inZone } from '../../lib/datetime';
import { ApiError } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import type { Appointment } from '../../lib/types';

export function MyAppointmentsPage() {
  const { t, i18n } = useTranslation();
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const { data: settings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const { data, isLoading, isError, error } = useMyAppointments(scope);
  const action = useAppointmentAction();
  const [toCancel, setToCancel] = useState<Appointment | null>(null);
  const [reason, setReason] = useState('');

  const cancelError = (() => {
    if (!action.isError) return null;
    const err = action.error;
    if (err instanceof ApiError && err.code === 'TOO_LATE_TO_CANCEL') {
      return t('errors.TOO_LATE_TO_CANCEL', { hours: (err.details as { hours?: number } | undefined)?.hours ?? settings?.minCancelNoticeHours });
    }
    return errorMessage(t, err);
  })();

  return (
    <>
      <PageHeader
        title={t('appointments.myTitle')}
        description={t('appointments.myIntro')}
        actions={
          <Link to="/app/book" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800">
            <CalendarPlus className="size-4" aria-hidden />
            {t('booking.title')}
          </Link>
        }
      />

      <div role="tablist" className="mb-4 inline-flex rounded-lg bg-slate-100 p-1">
        {(['upcoming', 'past'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium', scope === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
          >
            {t(`appointments.${s}`)}
          </button>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <div className="flex justify-center p-10 text-brand-700"><Spinner className="size-6" label={t('common.loading')} /></div>
        ) : isError ? (
          <div className="p-4"><Alert variant="error">{errorMessage(t, error)}</Alert></div>
        ) : !data?.length ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{scope === 'upcoming' ? t('appointments.noneUpcoming') : t('appointments.nonePast')}</p>
            {scope === 'upcoming' && (
              <Link to="/app/book" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">{t('booking.title')}</Link>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.map((a) => {
              const d = inZone(a.start, tz, i18n.language);
              const canCancel = a.status === 'requested' || a.status === 'confirmed';
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-6">
                  <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                    <span className="text-xs uppercase">{d.toLocaleString({ month: 'short' })}</span>
                    <span className="text-lg font-bold leading-none">{d.day}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 first-letter:uppercase">{d.toLocaleString({ weekday: 'long', day: 'numeric', month: 'long' })}</p>
                    <p className="flex items-center gap-1.5 text-sm text-slate-500">
                      <Clock className="size-3.5" aria-hidden />
                      {fmtTime(a.start, tz, i18n.language)} – {fmtTime(a.end, tz, i18n.language)}
                    </p>
                    {a.decisionReason && <p className="mt-1 text-xs text-slate-500">« {a.decisionReason} »</p>}
                  </div>
                  <StatusBadge status={a.status} />
                  {scope === 'upcoming' && canCancel && (
                    <Button variant="ghost" size="sm" onClick={() => { action.reset(); setReason(''); setToCancel(a); }}>
                      {a.status === 'requested' ? t('appointments.withdraw') : t('appointments.cancel')}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {settings && scope === 'upcoming' && (
        <p className="mt-3 text-xs text-slate-500">{t('appointments.cancelPolicy', { hours: settings.minCancelNoticeHours })}</p>
      )}

      <Modal
        open={Boolean(toCancel)}
        onClose={() => setToCancel(null)}
        title={t('appointments.cancelTitle')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToCancel(null)}>{t('common.back')}</Button>
            <Button
              variant="danger"
              loading={action.isPending}
              onClick={async () => {
                if (!toCancel) return;
                try {
                  await action.mutateAsync({ id: toCancel.id, action: 'cancel', reason });
                  setToCancel(null);
                } catch {
                  /* shown below */
                }
              }}
            >
              {t('appointments.confirmCancel')}
            </Button>
          </>
        }
      >
        {toCancel && (
          <div className="space-y-4">
            {cancelError && <Alert variant="error">{cancelError}</Alert>}
            <p className="text-sm text-slate-700">{t('appointments.cancelText', { when: fmtDateTime(toCancel.start, tz, i18n.language) })}</p>
            <TextArea label={t('appointments.reason')} optional maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
      </Modal>
    </>
  );
}
