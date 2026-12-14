import { CalendarOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Checkbox, SelectField, TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import {
  useCreateException,
  useDeleteException,
  useDeleteRule,
  useExceptions,
  useRules,
  useSaveRule,
  useSettings,
  useToggleRule,
  useUpdateSettings,
} from '../../features/schedule/api';
import { ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { weekdayNames } from '../../lib/datetime';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { formatDate } from '../../lib/format';
import type { AvailabilityRule, ClinicSettings, ExceptionKind } from '../../lib/types';

// ---------- Settings ----------

const SETTING_FIELDS: { key: keyof ClinicSettings; min: number; max: number }[] = [
  { key: 'sessionDurationMinutes', min: 10, max: 240 },
  { key: 'defaultCapacity', min: 1, max: 20 },
  { key: 'bookingWindowDays', min: 1, max: 365 },
  { key: 'minBookingNoticeHours', min: 0, max: 168 },
  { key: 'minCancelNoticeHours', min: 0, max: 168 },
  { key: 'maxPendingRequestsPerPatient', min: 1, max: 20 },
];

function SettingsCard({ settings, canWrite }: { settings: ClinicSettings; canWrite: boolean }) {
  const { t } = useTranslation();
  const update = useUpdateSettings();
  const [values, setValues] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setValues(Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, settings[f.key] as number])));
  }, [settings]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    try {
      await update.mutateAsync(values);
      setSaved(true);
    } catch {
      /* shown */
    }
  };

  return (
    <Card>
      <CardHeader title={t('schedule.settingsTitle')} description={t('schedule.settingsIntro')} />
      <form onSubmit={submit} className="space-y-4 p-5 sm:px-6">
        {update.isError && <Alert variant="error">{errorMessage(t, update.error)}</Alert>}
        {saved && <Alert variant="success">{t('users.saved')}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SETTING_FIELDS.map((f) => (
            <TextField
              key={f.key}
              label={t(`schedule.settings.${f.key}`)}
              type="number"
              inputMode="numeric"
              min={f.min}
              max={f.max}
              required
              disabled={!canWrite}
              value={values[f.key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: Number(e.target.value) }))}
            />
          ))}
        </div>
        {canWrite && <Button type="submit" loading={update.isPending}>{t('common.save')}</Button>}
      </form>
    </Card>
  );
}

// ---------- Weekly rules ----------

interface RuleFormState {
  weekdays: number[];
  mode: 'single' | 'range';
  startTime: string;
  endTime: string;
  capacity: string;
  durationMinutes: string;
  validFrom: string;
  validUntil: string;
  label: string;
}

const emptyRule: RuleFormState = { weekdays: [], mode: 'single', startTime: '14:00', endTime: '', capacity: '', durationMinutes: '', validFrom: '', validUntil: '', label: '' };

function toForm(r?: AvailabilityRule): RuleFormState {
  if (!r) return emptyRule;
  return {
    weekdays: r.weekdays,
    mode: r.endTime ? 'range' : 'single',
    startTime: r.startTime,
    endTime: r.endTime ?? '',
    capacity: r.capacity ? String(r.capacity) : '',
    durationMinutes: r.durationMinutes ? String(r.durationMinutes) : '',
    validFrom: r.validFrom ?? '',
    validUntil: r.validUntil ?? '',
    label: r.label ?? '',
  };
}

function RuleModal({ open, onClose, rule, settings }: { open: boolean; onClose: () => void; rule?: AvailabilityRule; settings: ClinicSettings }) {
  const { t, i18n } = useTranslation();
  const save = useSaveRule();
  const [f, setF] = useState<RuleFormState>(emptyRule);
  const names = weekdayNames(i18n.language, 'short');

  useEffect(() => {
    if (open) {
      setF(toForm(rule));
      save.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rule]);

  const set = <K extends keyof RuleFormState>(k: K, v: RuleFormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const toggleDay = (d: number) => set('weekdays', f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d].sort());
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const editing = Boolean(rule);
  const orNull = (v: string) => (v ? v : editing ? null : undefined);
  const numOrNull = (v: string) => (v ? Number(v) : editing ? null : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await save.mutateAsync({
        id: rule?.id,
        weekdays: f.weekdays,
        startTime: f.startTime,
        endTime: f.mode === 'range' ? f.endTime || undefined : editing ? null : undefined,
        capacity: numOrNull(f.capacity),
        durationMinutes: numOrNull(f.durationMinutes),
        validFrom: orNull(f.validFrom),
        validUntil: orNull(f.validUntil),
        label: f.label || undefined,
      });
      onClose();
    } catch {
      /* shown */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? t('schedule.editRule') : t('schedule.newRule')}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form="rule-form" loading={save.isPending} disabled={f.weekdays.length === 0}>{t('common.save')}</Button>
        </>
      }
    >
      <form id="rule-form" onSubmit={submit} className="space-y-5">
        {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">{t('schedule.days')}</legend>
          <div className="flex flex-wrap gap-2">
            {names.map((name, i) => {
              const d = i + 1;
              const on = f.weekdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDay(d)}
                  className={cn('h-10 min-w-14 rounded-lg px-3 text-sm font-medium capitalize ring-1 transition', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50')}
                >
                  {name}
                </button>
              );
            })}
          </div>
          {fieldErrors.weekdays && <p className="mt-1.5 text-xs text-red-600">{fieldMessage(t, fieldErrors.weekdays)}</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">{t('schedule.timeMode')}</legend>
          <div className="flex flex-wrap gap-4">
            {(['single', 'range'] as const).map((m) => (
              <label key={m} className="flex items-center gap-2 text-sm text-slate-700">
                <input type="radio" name="mode" checked={f.mode === m} onChange={() => set('mode', m)} className="accent-brand-700" />
                {t(`schedule.mode.${m}`)}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">{t(`schedule.modeHelp.${f.mode}`, { minutes: f.durationMinutes || settings.sessionDurationMinutes })}</p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={f.mode === 'range' ? t('schedule.from') : t('schedule.time')} type="time" step={300} required value={f.startTime} onChange={(e) => set('startTime', e.target.value)} error={fieldMessage(t, fieldErrors.startTime)} />
          {f.mode === 'range' && (
            <TextField label={t('schedule.until')} type="time" step={300} required value={f.endTime} onChange={(e) => set('endTime', e.target.value)} error={fieldMessage(t, fieldErrors.endTime)} />
          )}
          <TextField label={t('schedule.capacity')} type="number" min={1} max={20} optional placeholder={String(settings.defaultCapacity)} hint={t('schedule.defaultHint', { value: settings.defaultCapacity })} value={f.capacity} onChange={(e) => set('capacity', e.target.value)} />
          <TextField label={t('schedule.durationMinutes')} type="number" min={10} max={240} step={5} optional placeholder={String(settings.sessionDurationMinutes)} hint={t('schedule.defaultHint', { value: settings.sessionDurationMinutes })} value={f.durationMinutes} onChange={(e) => set('durationMinutes', e.target.value)} />
          <TextField label={t('schedule.validFrom')} type="date" optional value={f.validFrom} onChange={(e) => set('validFrom', e.target.value)} />
          <TextField label={t('schedule.validUntil')} type="date" optional value={f.validUntil} onChange={(e) => set('validUntil', e.target.value)} error={fieldMessage(t, fieldErrors.validUntil)} />
        </div>
        <TextField label={t('schedule.label')} optional maxLength={100} placeholder={t('schedule.labelPlaceholder')} value={f.label} onChange={(e) => set('label', e.target.value)} />
      </form>
    </Modal>
  );
}

function RulesCard({ settings, canWrite }: { settings: ClinicSettings; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { data: rules, isLoading } = useRules();
  const toggle = useToggleRule();
  const del = useDeleteRule();
  const [editing, setEditing] = useState<AvailabilityRule | undefined>();
  const [open, setOpen] = useState(false);
  const names = weekdayNames(i18n.language, 'short');

  return (
    <Card>
      <CardHeader
        title={t('schedule.rulesTitle')}
        description={t('schedule.rulesIntro')}
        actions={canWrite && (
          <Button size="sm" onClick={() => { setEditing(undefined); setOpen(true); }}>
            <Plus className="size-4" aria-hidden />
            {t('schedule.newRule')}
          </Button>
        )}
      />
      {(toggle.isError || del.isError) && <div className="px-5 pt-3"><Alert variant="error">{errorMessage(t, toggle.error ?? del.error)}</Alert></div>}
      {isLoading ? null : !rules?.length ? (
        <p className="p-8 text-center text-sm text-slate-500">{t('schedule.noRules')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rules.map((r) => (
            <li key={r.id} className={cn('flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6', !r.isActive && 'opacity-60')}>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">
                  <span className="capitalize">{r.weekdays.map((d) => names[d - 1]).join(', ')}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <bdi dir="ltr">{r.endTime ? `${r.startTime} – ${r.endTime}` : r.startTime}</bdi>
                </p>
                <p className="text-sm text-slate-500">
                  {t('schedule.ruleSummary', { capacity: r.capacity ?? settings.defaultCapacity, minutes: r.durationMinutes ?? settings.sessionDurationMinutes })}
                  {(r.validFrom || r.validUntil) && ` · ${r.validFrom ? formatDate(r.validFrom, i18n.language) : '…'} → ${r.validUntil ? formatDate(r.validUntil, i18n.language) : '…'}`}
                  {r.label && ` · ${r.label}`}
                </p>
              </div>
              {!r.isActive && <Badge>{t('common.inactive')}</Badge>}
              {canWrite && (
                <div className="flex items-center gap-1">
                  <Checkbox label={<span className="sr-only">{t('common.active')}</span>} checked={r.isActive} onChange={(e) => toggle.mutate({ id: r.id, isActive: e.target.checked })} title={t('common.active')} />
                  <Button variant="ghost" size="sm" onClick={() => { setEditing(r); setOpen(true); }} aria-label={t('common.edit')}><Pencil className="size-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => window.confirm(t('schedule.deleteRuleConfirm')) && del.mutate(r.id)} aria-label={t('common.delete')}><Trash2 className="size-4 text-red-600" /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <RuleModal open={open} onClose={() => setOpen(false)} rule={editing} settings={settings} />
    </Card>
  );
}

// ---------- Exceptions ----------

function ExceptionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateException();
  const [kind, setKind] = useState<ExceptionKind>('closed');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [startTime, setStartTime] = useState('');
  const [capacity, setCapacity] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    setKind('closed');
    setDateFrom('');
    setDateTo('');
    setStartTime('');
    setCapacity('');
    setReason('');
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fieldErrors = create.error instanceof ApiError ? create.error.fieldErrors : {};
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await create.mutateAsync({
        kind,
        dateFrom,
        dateTo: kind === 'closed' && dateTo ? dateTo : undefined,
        startTime: startTime || undefined,
        capacity: capacity ? Number(capacity) : undefined,
        reason: reason || undefined,
      });
      onClose();
    } catch {
      /* shown */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('schedule.newException')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form="exception-form" loading={create.isPending}>{t('common.save')}</Button>
        </>
      }
    >
      <form id="exception-form" onSubmit={submit} className="space-y-4">
        {create.isError && <Alert variant="error">{errorMessage(t, create.error)}</Alert>}
        <SelectField label={t('schedule.exceptionKind')} value={kind} onChange={(e) => setKind(e.target.value as ExceptionKind)} hint={t(`schedule.kindHelp.${kind}`)}>
          {(['closed', 'capacity', 'extra'] as const).map((k) => (
            <option key={k} value={k}>{t(`schedule.kind.${k}`)}</option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={kind === 'closed' ? t('schedule.from') : t('schedule.date')} type="date" required value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} error={fieldMessage(t, fieldErrors.dateFrom)} />
          {kind === 'closed' && (
            <TextField label={t('schedule.until')} type="date" optional value={dateTo} min={dateFrom} onChange={(e) => setDateTo(e.target.value)} error={fieldMessage(t, fieldErrors.dateTo)} />
          )}
          <TextField
            label={t('schedule.time')}
            type="time"
            step={300}
            required={kind !== 'closed'}
            optional={kind === 'closed'}
            hint={kind === 'closed' ? t('schedule.closedTimeHint') : undefined}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            error={fieldMessage(t, fieldErrors.startTime)}
          />
          {kind !== 'closed' && (
            <TextField label={t('schedule.capacity')} type="number" min={1} max={20} required={kind === 'capacity'} optional={kind === 'extra'} value={capacity} onChange={(e) => setCapacity(e.target.value)} error={fieldMessage(t, fieldErrors.capacity)} />
          )}
        </div>
        <TextField label={t('schedule.reason')} optional maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </form>
    </Modal>
  );
}

function ExceptionsCard({ canWrite }: { canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { data, isLoading } = useExceptions();
  const del = useDeleteException();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <CardHeader
        title={t('schedule.exceptionsTitle')}
        description={t('schedule.exceptionsIntro')}
        actions={canWrite && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            <CalendarOff className="size-4" aria-hidden />
            {t('schedule.newException')}
          </Button>
        )}
      />
      {isLoading ? null : !data?.length ? (
        <p className="p-8 text-center text-sm text-slate-500">{t('schedule.noExceptions')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
              <Badge tone={e.kind === 'closed' ? 'red' : e.kind === 'capacity' ? 'amber' : 'green'}>{t(`schedule.kind.${e.kind}`)}</Badge>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium text-slate-900">
                  {formatDate(e.dateFrom, i18n.language)}
                  {e.dateTo !== e.dateFrom && ` → ${formatDate(e.dateTo, i18n.language)}`}
                  {e.startTime && <bdi dir="ltr" className="ms-2">{e.startTime}</bdi>}
                  {e.capacity && <span className="ms-2 text-slate-500">· {t('schedule.ruleSummaryCapacity', { capacity: e.capacity })}</span>}
                </p>
                {e.reason && <p className="text-slate-500">{e.reason}</p>}
              </div>
              {canWrite && (
                <Button variant="ghost" size="sm" onClick={() => del.mutate(e.id)} aria-label={t('common.delete')}><Trash2 className="size-4 text-red-600" /></Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ExceptionModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

export function SchedulePage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data: settings, isLoading } = useSettings();
  if (isLoading || !settings) return <PageLoader />;
  const canWrite = can('schedule.write');
  return (
    <>
      <PageHeader title={t('schedule.title')} description={t('schedule.intro')} />
      <div className="space-y-6">
        <RulesCard settings={settings} canWrite={canWrite} />
        <ExceptionsCard canWrite={canWrite} />
        <SettingsCard settings={settings} canWrite={canWrite} />
      </div>
    </>
  );
}
