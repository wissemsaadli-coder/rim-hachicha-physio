import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DateTime } from 'luxon';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { localeFor } from '../../lib/format';

interface Props {
  start: DateTime;
  onChange: (start: DateTime) => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
}

export function WeekNav({ start, onChange, canGoBack = true, canGoForward = true }: Props) {
  const { t, i18n } = useTranslation();
  const end = start.plus({ days: 6 });
  const fmt = (d: DateTime) => d.setLocale(localeFor(i18n.language)).toLocaleString({ day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => onChange(start.minus({ weeks: 1 }))} disabled={!canGoBack} aria-label={t('schedule.previousWeek')}>
        <ChevronLeft className="size-4 rtl:-scale-x-100" />
      </Button>
      <p className="min-w-40 text-center text-sm font-semibold text-slate-800" aria-live="polite">
        {fmt(start)} – {fmt(end)}
      </p>
      <Button variant="secondary" size="sm" onClick={() => onChange(start.plus({ weeks: 1 }))} disabled={!canGoForward} aria-label={t('schedule.nextWeek')}>
        <ChevronRight className="size-4 rtl:-scale-x-100" />
      </Button>
    </div>
  );
}
