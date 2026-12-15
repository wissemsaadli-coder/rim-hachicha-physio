import { DateTime } from 'luxon';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/datetime';
import { errorMessage, fieldMessage } from '../../lib/errors';
import type { Appointment, TreatmentPlan, TreatmentSession } from '../../lib/types';
import { usePlans, useSaveSession, type SessionInput } from './api';

const PAIN = Array.from({ length: 11 }, (_, i) => i);

interface Props {
  open: boolean;
  onClose: () => void;
  patientId: string;
  timezone: string;
  defaultDuration: number;
  session?: TreatmentSession | null;
  /** Record the session of this appointment: its date and length are used. */
  appointment?: Appointment | null;
}

function initial(session: TreatmentSession | null | undefined, plans: TreatmentPlan[] | undefined, tz: string, defaultDuration: number) {
  const activePlan = plans?.find((p) => p.status === 'active');
  return {
    planId: session ? (session.plan ?? '') : (activePlan?.id ?? ''),
    date: session
      ? DateTime.fromISO(session.date, { zone: tz }).toFormat("yyyy-MM-dd'T'HH:mm")
      : DateTime.now().setZone(tz).startOf('hour').toFormat("yyyy-MM-dd'T'HH:mm"),
    durationMinutes: String(session?.durationMinutes ?? defaultDuration),
    summary: session?.summary ?? '',
    homeExercises: session?.homeExercises ?? '',
    painBefore: session?.painBefore != null ? String(session.painBefore) : '',
    painAfter: session?.painAfter != null ? String(session.painAfter) : '',
    privateNotes: session?.privateNotes ?? '',
  };
}

export function SessionFormModal({ open, onClose, patientId, timezone, defaultDuration, session, appointment }: Props) {
  const { t, i18n } = useTranslation();
  const { data: plans } = usePlans(patientId, open);
  const save = useSaveSession(patientId);
  const [form, setForm] = useState(() => initial(session, plans, timezone, defaultDuration));
  const [touchedPlan, setTouchedPlan] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial(session, plans, timezone, defaultDuration));
      setTouchedPlan(false);
      save.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session?.id, appointment?.id]);

  // Plans arrive after opening: preselect the active one unless the user chose.
  useEffect(() => {
    if (open && !session && !touchedPlan && plans) {
      setForm((f) => ({ ...f, planId: plans.find((p) => p.status === 'active')?.id ?? '' }));
    }
  }, [open, plans, session, touchedPlan]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const fe = (path: string) => fieldMessage(t, fieldErrors[path]);
  const selectablePlans = (plans ?? []).filter((p) => p.status !== 'cancelled' || p.id === form.planId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const pain = (v: string) => (v === '' ? null : Number(v));
    const input: SessionInput & { id?: string } = {
      id: session?.id,
      planId: form.planId || null,
      summary: form.summary.trim(),
      homeExercises: form.homeExercises.trim(),
      painBefore: pain(form.painBefore),
      painAfter: pain(form.painAfter),
      privateNotes: form.privateNotes.trim(),
    };
    if (appointment && !session) {
      input.appointmentId = appointment.id;
    } else {
      const when = DateTime.fromISO(form.date, { zone: timezone });
      input.date = when.isValid ? when.toUTC().toISO()! : form.date;
      input.durationMinutes = Number(form.durationMinutes);
    }
    if (!session && !input.planId) delete input.planId;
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
      title={session ? t('treatment.editSession') : t('treatment.recordSession')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="session-form" loading={save.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="session-form" onSubmit={submit} className="space-y-4" noValidate>
        {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
        {appointment && !session ? (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 first-letter:uppercase">
            {fmtDateTime(appointment.start, timezone, i18n.language)}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t('treatment.dateTime')} type="datetime-local" value={form.date} onChange={(e) => set('date', e.target.value)} required error={fe('date')} />
            <TextField
              label={t('treatment.duration')}
              type="number"
              inputMode="numeric"
              min={5}
              max={480}
              step={5}
              value={form.durationMinutes}
              onChange={(e) => set('durationMinutes', e.target.value)}
              error={fe('durationMinutes')}
            />
          </div>
        )}
        <SelectField
          label={t('treatment.plan')}
          optional
          value={form.planId}
          onChange={(e) => {
            setTouchedPlan(true);
            set('planId', e.target.value);
          }}
        >
          <option value="">{t('treatment.noPlan')}</option>
          {selectablePlans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </SelectField>
        <TextArea label={t('treatment.summary')} hint={t('treatment.summaryHint')} optional value={form.summary} onChange={(e) => set('summary', e.target.value)} maxLength={3000} />
        <TextArea label={t('treatment.homeExercises')} optional value={form.homeExercises} onChange={(e) => set('homeExercises', e.target.value)} maxLength={3000} />
        <div className="grid gap-4 sm:grid-cols-2">
          {(['painBefore', 'painAfter'] as const).map((k) => (
            <SelectField key={k} label={t(`treatment.${k}`)} optional value={form[k]} onChange={(e) => set(k, e.target.value)}>
              <option value="">—</option>
              {PAIN.map((n) => (
                <option key={n} value={n}>
                  {n} / 10
                </option>
              ))}
            </SelectField>
          ))}
        </div>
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
