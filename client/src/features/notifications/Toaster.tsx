import { Bell, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { dismissToast, useToasts } from './toasts';

/** New notifications pop up briefly in the corner; screen readers hear them politely. */
export function Toaster() {
  const { t } = useTranslation();
  const toasts = useToasts();
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:end-4 sm:items-end">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-slate-900 p-4 text-sm text-white shadow-xl">
          <Bell className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden />
          <div className="min-w-0 flex-1">
            <p>{toast.text}</p>
            {toast.link && (
              <Link to={toast.link} onClick={() => dismissToast(toast.id)} className="mt-1 inline-block font-medium text-brand-300 hover:underline">
                {t('notifications.view')}
              </Link>
            )}
          </div>
          <button type="button" onClick={() => dismissToast(toast.id)} className="rounded p-0.5 text-slate-300 hover:text-white" aria-label={t('common.close')}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
