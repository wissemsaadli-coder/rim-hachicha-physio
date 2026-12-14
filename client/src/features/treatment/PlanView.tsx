import { CheckCircle2, Circle, CircleDot, Flag, Lock, Target } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';
import { cn } from '../../lib/cn';
import { formatDay } from '../../lib/format';
import type { PhaseStatus, PlanStatus, TreatmentPlan } from '../../lib/types';

const planTone: Record<PlanStatus, 'green' | 'amber' | 'brand' | 'gray'> = {
  active: 'green',
  paused: 'amber',
  completed: 'brand',
  cancelled: 'gray',
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const { t } = useTranslation();
  return <Badge tone={planTone[status]}>{t(`treatment.planStatus.${status}`)}</Badge>;
}

const phaseIcon: Record<PhaseStatus, ReactNode> = {
  done: <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />,
  in_progress: <CircleDot className="size-5 text-brand-700" aria-hidden />,
  upcoming: <Circle className="size-5 text-slate-300" aria-hidden />,
};

/** Sessions done against the planned number, as a bar the patient can read at a glance. */
export function Progress({ done, planned }: { done: number; planned?: number }) {
  const { t } = useTranslation();
  if (!planned) return <p className="text-sm text-slate-600">{t('treatment.sessionsDone', { count: done })}</p>;
  const pct = Math.min(100, Math.round((done / planned) * 100));
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="text-slate-600">{t('treatment.progress', { done, planned })}</span>
        <span className="font-medium text-slate-900">{pct}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={planned}
        aria-valuenow={Math.min(done, planned)}
        aria-label={t('treatment.progress', { done, planned })}
      >
        <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/**
 * The full process of a treatment plan: goals, phases as steps, next step.
 * Shared by the patient's own view and the patient file seen by the team.
 */
export function PlanView({ plan, showPrivate = false }: { plan: TreatmentPlan; showPrivate?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
        <span>
          {t('treatment.startedOn', { date: formatDay(plan.startDate, lang) })}
          {plan.endDate && ` · ${t('treatment.endsOn', { date: formatDay(plan.endDate, lang) })}`}
        </span>
      </div>

      {plan.condition && <p dir="auto" className="text-sm text-slate-700">{plan.condition}</p>}

      <Progress done={plan.sessionsDone} planned={plan.plannedSessions} />

      {plan.nextStep && plan.status !== 'completed' && plan.status !== 'cancelled' && (
        <div className="flex gap-3 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-100">
          <Flag className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-brand-900">{t('treatment.nextStep')}</p>
            <p dir="auto" className="mt-0.5 whitespace-pre-wrap text-sm text-brand-900">{plan.nextStep}</p>
          </div>
        </div>
      )}

      {plan.goals && (
        <div className="flex gap-3">
          <Target className="mt-0.5 size-5 shrink-0 text-slate-500" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-slate-900">{t('treatment.goals')}</p>
            <p dir="auto" className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{plan.goals}</p>
          </div>
        </div>
      )}

      {plan.phases.length > 0 && (
        <div>
          <h4 className="mb-3 text-sm font-semibold text-slate-900">{t('treatment.process')}</h4>
          <ol className="relative space-y-4">
            {plan.phases.map((phase, i) => (
              <li key={phase.id} className="relative flex gap-3">
                {i < plan.phases.length - 1 && (
                  <span className="absolute start-2.5 top-6 -bottom-4 w-px -translate-x-1/2 bg-slate-200 rtl:translate-x-1/2" aria-hidden />
                )}
                <span className="relative z-10 bg-white">{phaseIcon[phase.status]}</span>
                <div className="min-w-0 flex-1 pb-1">
                  <p dir="auto" className={cn('text-sm font-medium', phase.status === 'upcoming' ? 'text-slate-600' : 'text-slate-900')}>
                    {phase.title}
                    <span className="sr-only"> ({t(`treatment.phaseStatus.${phase.status}`)})</span>
                  </p>
                  {phase.status === 'in_progress' && (
                    <span className="mt-1 inline-block">
                      <Badge tone="brand">{t('treatment.phaseStatus.in_progress')}</Badge>
                    </span>
                  )}
                  {phase.description && <p dir="auto" className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{phase.description}</p>}
                  {phase.plannedSessions ? (
                    <p className="mt-0.5 text-xs text-slate-500">{t('treatment.plannedSessionsCount', { count: phase.plannedSessions })}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {showPrivate && plan.privateNotes && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-100">
          <p className="flex items-center gap-1.5 font-semibold text-amber-900">
            <Lock className="size-4" aria-hidden />
            {t('treatment.privateNotes')}
          </p>
          <p dir="auto" className="mt-1 whitespace-pre-wrap text-amber-900">{plan.privateNotes}</p>
        </div>
      )}
    </div>
  );
}
