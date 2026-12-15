import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { cn } from '../../lib/cn';
import { fmtDateTime } from '../../lib/datetime';
import { formatDateTime } from '../../lib/format';
import type { AppNotification } from '../../lib/types';
import { useSettings } from '../schedule/api';
import { useMarkRead, useNotifications } from './api';

export function NotificationBell() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data } = useNotifications();
  const { data: settings } = useSettings();
  const markRead = useMarkRead();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const tz = settings?.timezone ?? 'Africa/Tunis';
  const message = (n: AppNotification) =>
    t(`notifications.${n.type}`, {
      name: n.data.patientName ?? '',
      when: n.data.start ? fmtDateTime(n.data.start, tz, i18n.language) : '',
    });

  const openNotification = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n.id);
    setOpen(false);
    navigate(user?.role === 'client' ? '/app/appointments' : '/app/agenda');
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="size-5" aria-hidden />
        {/* Name from content, not aria-label, so the visible badge never contradicts it. */}
        <span className="sr-only">{unread ? t('notifications.titleWithCount', { count: unread }) : t('notifications.title')}</span>
        {unread > 0 && (
          <span aria-hidden className="absolute -top-0.5 -end-0.5 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute end-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-900">{t('notifications.title')}</p>
            {unread > 0 && (
              <button type="button" onClick={() => markRead.mutate('all')} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                <CheckCheck className="size-3.5" aria-hidden />
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {!data?.items.length && <li className="px-4 py-8 text-center text-sm text-slate-500">{t('notifications.empty')}</li>}
            {data?.items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => openNotification(n)}
                  className={cn('flex w-full gap-3 px-4 py-3 text-start hover:bg-slate-50', !n.readAt && 'bg-brand-50/50')}
                >
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand-600')} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-800">{message(n)}</span>
                    {n.data.reason && <span className="mt-0.5 block text-xs text-slate-500">« {n.data.reason} »</span>}
                    <span className="mt-0.5 block text-xs text-slate-500">{formatDateTime(n.createdAt, i18n.language)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
