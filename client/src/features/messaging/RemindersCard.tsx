import { BellRing } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox, SelectField } from '../../components/ui/Field';
import { errorMessage } from '../../lib/errors';
import { MESSAGE_EVENTS, PATIENT_EVENTS, eventKey, useSaveMessaging, type MessageEvent, type MessagingSettings } from './api';

const HOURS = [2, 3, 6, 12, 24, 48, 72];
const TEAM_EVENTS = MESSAGE_EVENTS.filter((e) => !(PATIENT_EVENTS as readonly string[]).includes(e));
/** Reminders have their own switch above, so they are not in the event list. */
const PATIENT_UPDATES = PATIENT_EVENTS.filter((e) => e !== 'appointment.reminder');
const REMINDER: MessageEvent = 'appointment.reminder';

/** When reminders go out, and which events send a message at all. */
export function RemindersCard({ settings }: { settings: Pick<MessagingSettings, 'reminders' | 'events'> }) {
  const { t } = useTranslation();
  const save = useSaveMessaging();
  // One switch for reminders: on only when both the reminder settings and the event list say so.
  const initialReminders = { ...settings.reminders, enabled: settings.reminders.enabled && settings.events.includes(REMINDER) };
  const [reminders, setReminders] = useState(initialReminders);
  const [events, setEvents] = useState<MessageEvent[]>(settings.events.filter((e) => e !== REMINDER));
  const [saved, setSaved] = useState(false);

  const hours = HOURS.includes(reminders.hoursBefore) ? HOURS : [...HOURS, reminders.hoursBefore].sort((a, b) => a - b);
  const dirty =
    reminders.enabled !== initialReminders.enabled ||
    reminders.hoursBefore !== initialReminders.hoursBefore ||
    events.length !== settings.events.filter((e) => e !== REMINDER).length ||
    events.some((e) => !settings.events.includes(e));

  const toggle = (event: MessageEvent, on: boolean) => setEvents((prev) => (on ? [...prev, event] : prev.filter((e) => e !== event)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    save.mutate({ reminders, events: reminders.enabled ? [REMINDER, ...events] : events }, { onSuccess: () => setSaved(true) });
  };

  const eventList = (list: readonly MessageEvent[]) =>
    list.map((ev) => (
      <Checkbox
        key={ev}
        label={t(`messaging.events.${eventKey(ev)}`)}
        description={t(`messaging.eventHelp.${eventKey(ev)}`)}
        checked={events.includes(ev)}
        onChange={(e) => toggle(ev, e.target.checked)}
      />
    ));

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <BellRing className="size-5 text-brand-700" aria-hidden />
            {t('messaging.reminders.title')}
          </span>
        }
        description={t('messaging.reminders.intro')}
      />
      <form onSubmit={submit} className="space-y-6 p-5 sm:px-6">
        <div className="flex flex-wrap items-end gap-4">
          <Checkbox
            className="flex-1"
            label={t('messaging.reminders.enable')}
            description={t('messaging.reminders.enableHelp')}
            checked={reminders.enabled}
            onChange={(e) => setReminders((r) => ({ ...r, enabled: e.target.checked }))}
          />
          <SelectField
            wrapperClassName="w-48"
            label={t('messaging.reminders.when')}
            value={reminders.hoursBefore}
            disabled={!reminders.enabled}
            onChange={(e) => setReminders((r) => ({ ...r, hoursBefore: Number(e.target.value) }))}
          >
            {hours.map((h) => (
              <option key={h} value={h}>
                {t('messaging.reminders.hoursBefore', { count: h })}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <fieldset>
            <legend className="text-sm font-medium text-slate-900">{t('messaging.reminders.toPatients')}</legend>
            <div className="mt-3 space-y-3">{eventList(PATIENT_UPDATES)}</div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-slate-900">{t('messaging.reminders.toTeam')}</legend>
            <p className="mt-0.5 text-xs text-slate-500">{t('messaging.reminders.toTeamHelp')}</p>
            <div className="mt-3 space-y-3">{eventList(TEAM_EVENTS)}</div>
          </fieldset>
        </div>

        <div aria-live="polite" className="empty:hidden">
          {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
          {saved && !dirty && <Alert variant="success">{t('messaging.saved')}</Alert>}
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending} disabled={!dirty}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
