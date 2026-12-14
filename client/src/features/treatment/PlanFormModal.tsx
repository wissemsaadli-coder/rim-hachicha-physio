import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { toDateInput } from '../../lib/format';
import type { PhaseStatus, PlanStatus, TreatmentPlan } from '../../lib/types';
import { useSavePlan, type PlanInput } from './api';

const PLAN_STATUSES: PlanStatus[] = ['active', 'paused', 'completed', 'cancelled'];
const PHASE_STATUSES: PhaseStatus[] = ['upcoming', 'in_progress', 'done'];

type PhaseDraft = { key: string; id?: string; title: string; description: string; status: PhaseStatus; plannedSessions: string };

let keySeq = 0;
const newKey = () => `p${++keySeq}`;

function emptyForm(plan?: TreatmentPlan | null) {
  return {
    title: plan?.title ?? '',
    condition: plan?.condition ?? '',
    goals: plan?.goals ?? '',
    status: plan?.status ?? ('active' as PlanStatus),
    startDate: toDateInput(plan?.startDate) || new Date().toISOString().slice(0, 10),
    endDate: toDateInput(plan?.endDate),
    plannedSessions: plan?.plannedSessions ? String(plan.plannedSessions) : '',
    nextStep: plan?.nextStep ?? '',
    privateNotes: plan?.privateNotes ?? '',
    phases: (plan?.phases ?? []).map<PhaseDraft>((p) => ({
      key: newKey(),
      id: p.id,
      title: p.title,
      description: p.description ?? '',
      status: p.status,
      plannedSessions: p.plannedSessions ? String(p.plannedSessions) : '',
    })),
  };
}

const intOrUndefined = (v: string) => (v.trim() === '' ? undefined : Number(v));

export function PlanFormModal({ open, onClose, patientId, plan }: { open: boolean; onClose: () => void; patientId: string; plan?: TreatmentPlan | null }) {
  const { t } = useTranslation();
  const save = useSavePlan(patientId);
  const [form, setForm] = useState(() => emptyForm(plan));

  useEffect(() => {
    if (open) {
      setForm(emptyForm(plan));
      save.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.id]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setPhase = (key: string, patch: Partial<PhaseDraft>) =>
    setForm((f) => ({ ...f, phases: f.phases.map((p) => (p.key === key ? { ...p, ...patch } : p)) }));
  const movePhase = (index: number, delta: number) =>
    setForm((f) => {
      const phases = [...f.phases];
      const [p] = phases.splice(index, 1);
      if (p) phases.splice(index + delta, 0, p);
      return { ...f, phases };
    });

  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const fe = (path: string) => fieldMessage(t, fieldErrors[path]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input: PlanInput & { id?: string } = {
      id: plan?.id,
      title: form.title.trim(),
      condition: form.condition.trim(),
      goals: form.goals.trim(),
      status: form.status,
      startDate: form.startDate,
      endDate: form.endDate || null,
      plannedSessions: intOrUndefined(form.plannedSessions) ?? null,
      nextStep: form.nextStep.trim(),
      privateNotes: form.privateNotes.trim(),
      phases: form.phases
        .filter((p) => p.title.trim())
        .map((p) => ({
          ...(p.id ? { id: p.id } : {}),
          title: p.title.trim(),
          description: p.description.trim() || undefined,
          status: p.status,
          plannedSessions: intOrUndefined(p.plannedSessions),
        })),
    };
    try {
      await save.mutateAsync(input);
      onClose();
    } catch {
      /* shown below */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={plan ? t('treatment.editPlan') : t('treatment.newPlan')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="plan-form" loading={save.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={submit} className="space-y-4" noValidate>
        {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
        <TextField
          label={t('treatment.planTitle')}
          placeholder={t('treatment.planTitlePlaceholder')}
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          required
          maxLength={150}
          error={fe('title')}
        />
        <TextField
          label={t('treatment.condition')}
          optional
          value={form.condition}
          onChange={(e) => set('condition', e.target.value)}
          maxLength={500}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label={t('treatment.startDate')} type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} required error={fe('startDate')} />
          <TextField label={t('treatment.endDate')} type="date" optional value={form.endDate} min={form.startDate} onChange={(e) => set('endDate', e.target.value)} error={fe('endDate')} />
          <TextField
            label={t('treatment.plannedSessions')}
            type="number"
            inputMode="numeric"
            min={0}
            max={500}
            optional
            value={form.plannedSessions}
            onChange={(e) => set('plannedSessions', e.target.value)}
            error={fe('plannedSessions')}
          />
        </div>
        {plan && (
          <SelectField label={t('treatment.status')} value={form.status} onChange={(e) => set('status', e.target.value as PlanStatus)}>
            {PLAN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`treatment.planStatus.${s}`)}
              </option>
            ))}
          </SelectField>
        )}
        <TextArea label={t('treatment.goals')} optional value={form.goals} onChange={(e) => set('goals', e.target.value)} maxLength={2000} />

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-medium text-slate-700">{t('treatment.process')}</legend>
          <p className="text-xs text-slate-500">{t('treatment.processHelp')}</p>
          {form.phases.map((p, i) => (
            <div key={p.key} className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
              <div className="flex items-end gap-2">
                <TextField
                  wrapperClassName="flex-1"
                  label={t('treatment.phaseTitle', { n: i + 1 })}
                  value={p.title}
                  onChange={(e) => setPhase(p.key, { title: e.target.value })}
                  maxLength={120}
                  error={fe(`phases.${i}.title`)}
                />
                <div className="flex gap-1 pb-1">
                  <button type="button" disabled={i === 0} onClick={() => movePhase(i, -1)} className="rounded-md p-2 text-slate-500 hover:bg-white disabled:opacity-30" aria-label={t('treatment.moveUp')}>
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={i === form.phases.length - 1}
                    onClick={() => movePhase(i, 1)}
                    className="rounded-md p-2 text-slate-500 hover:bg-white disabled:opacity-30"
                    aria-label={t('treatment.moveDown')}
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, phases: f.phases.filter((x) => x.key !== p.key) }))}
                    className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                    aria-label={t('treatment.removePhase')}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label={t('treatment.status')} value={p.status} onChange={(e) => setPhase(p.key, { status: e.target.value as PhaseStatus })}>
                  {PHASE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`treatment.phaseStatus.${s}`)}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  label={t('treatment.plannedSessions')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={200}
                  optional
                  value={p.plannedSessions}
                  onChange={(e) => setPhase(p.key, { plannedSessions: e.target.value })}
                />
              </div>
              <TextArea label={t('treatment.phaseDescription')} optional rows={2} value={p.description} maxLength={2000} onChange={(e) => setPhase(p.key, { description: e.target.value })} />
            </div>
          ))}
          {form.phases.length < 20 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setForm((f) => ({ ...f, phases: [...f.phases, { key: newKey(), title: '', description: '', status: 'upcoming', plannedSessions: '' }] }))
              }
            >
              <Plus className="size-4" aria-hidden />
              {t('treatment.addPhase')}
            </Button>
          )}
        </fieldset>

        <TextArea label={t('treatment.nextStep')} hint={t('treatment.nextStepHint')} optional value={form.nextStep} onChange={(e) => set('nextStep', e.target.value)} maxLength={1000} />
        <TextArea
          label={t('treatment.privateNotes')}
          hint={t('treatment.privateNotesHint')}
          optional
          value={form.privateNotes}
          onChange={(e) => set('privateNotes', e.target.value)}
          maxLength={5000}
        />
      </form>
    </Modal>
  );
}
