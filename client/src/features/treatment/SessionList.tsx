import { Dumbbell, Lock, Pencil, Receipt, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';
import { fmtDateTime } from '../../lib/datetime';
import { fullName } from '../../lib/format';
import type { TreatmentPlan, TreatmentSession } from '../../lib/types';

function PainScale({ before, after }: { before?: number; after?: number }) {
  const { t } = useTranslation();
  if (before == null && after == null) return null;
  return (
    <p className="text-xs text-slate-600">
      {t('treatment.pain')}{' '}
      <span className="font-medium text-slate-900">
        <bdi>{before ?? '–'}</bdi>/10 → <bdi>{after ?? '–'}</bdi>/10
      </span>
    </p>
  );
}

interface Props {
  sessions: TreatmentSession[];
  plans?: TreatmentPlan[];
  timezone: string;
  /** Staff: show internal notes and edit actions. */
  onEdit?: (s: TreatmentSession) => void;
  onDelete?: (s: TreatmentSession) => void;
  showPrivate?: boolean;
}

/** Sessions, newest first, with what was done and the exercises to do at home. */
export function SessionList({ sessions, plans = [], timezone, onEdit, onDelete, showPrivate }: Props) {
  const { t, i18n } = useTranslation();
  const planTitle = (id?: string) => plans.find((p) => p.id === id)?.title;
  if (!sessions.length) return <p className="p-5 text-sm text-slate-500">{t('treatment.noSessions')}</p>;
  return (
    <ol className="divide-y divide-slate-100">
      {sessions.map((s, i) => (
        <li key={s.id} className="flex gap-4 px-5 py-4 sm:px-6">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800"
            aria-hidden
          >
            {sessions.length - i}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="font-medium text-slate-900 first-letter:uppercase">{fmtDateTime(s.date, timezone, i18n.language)}</p>
              <span className="text-xs text-slate-500">{t('treatment.minutes', { count: s.durationMinutes })}</span>
              {planTitle(s.plan) && <Badge>{planTitle(s.plan)}</Badge>}
              {onEdit && s.invoice && (
                <Badge tone="green">
                  <Receipt className="me-1 size-3" aria-hidden />
                  {t('billing.billed')}
                </Badge>
              )}
            </div>
            {s.therapist && <p className="text-xs text-slate-500">{t('treatment.with', { name: fullName(s.therapist) })}</p>}
            {s.summary && <p dir="auto" className="whitespace-pre-wrap text-sm text-slate-700">{s.summary}</p>}
            <PainScale before={s.painBefore} after={s.painAfter} />
            {s.homeExercises && (
              <div className="flex gap-2 rounded-lg bg-slate-50 p-3 text-sm">
                <Dumbbell className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
                <div>
                  <p className="font-medium text-slate-900">{t('treatment.homeExercises')}</p>
                  <p dir="auto" className="whitespace-pre-wrap text-slate-700">{s.homeExercises}</p>
                </div>
              </div>
            )}
            {showPrivate && s.privateNotes && (
              <p className="flex gap-1.5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <Lock className="mt-0.5 size-4 shrink-0" aria-label={t('treatment.privateNotes')} />
                <span dir="auto" className="whitespace-pre-wrap">{s.privateNotes}</span>
              </p>
            )}
          </div>
          {(onEdit || onDelete) && (
            <div className="flex shrink-0 items-start gap-1">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(s)}
                  className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label={t('common.edit')}
                >
                  <Pencil className="size-4" />
                </button>
              )}
              {onDelete && !s.invoice && (
                <button
                  type="button"
                  onClick={() => onDelete(s)}
                  className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                  aria-label={t('common.delete')}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
