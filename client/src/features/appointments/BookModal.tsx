import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { fmtDateTime } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import type { Slot, User } from '../../lib/types';
import { useBookAppointment } from './api';
import { PatientPicker } from './PatientPicker';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Book into this slot; when null, staff choose any date and time (outside the schedule). */
  slot: Slot | null;
  timezone: string;
  defaultDuration: number;
}

export function BookModal({ open, onClose, slot, timezone, defaultDuration }: Props) {
  const { t, i18n } = useTranslation();
  const book = useBookAppointment();
  const [patient, setPatient] = useState<User | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(defaultDuration);

  useEffect(() => {
    if (!open) return;
    setPatient(null);
    setNote('');
    setDate(DateTime.now().setZone(timezone).toISODate()!);
    setTime('');
    setDuration(defaultDuration);
    book.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const custom = !slot;
  const customStart = date && time ? DateTime.fromISO(`${date}T${time}`, { zone: timezone }) : null;
  const canSubmit = Boolean(patient) && (!custom || Boolean(customStart?.isValid));

  const submit = async () => {
    if (!patient) return;
    try {
      await book.mutateAsync({
        patientId: patient.id,
        start: slot ? slot.start : customStart!.toUTC().toISO()!,
        staffNote: note.trim() || undefined,
        ...(custom ? { outsideSchedule: true, durationMinutes: duration } : {}),
      });
      onClose();
    } catch {
      /* shown in the modal */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={custom ? t('agenda.bookCustom') : t('agenda.bookTitle', { when: fmtDateTime(slot!.start, timezone, i18n.language) })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={submit} disabled={!canSubmit} loading={book.isPending}>{t('agenda.book')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {book.isError && <Alert variant="error">{errorMessage(t, book.error)}</Alert>}
        {slot && <p className="text-sm text-slate-600">{t('agenda.seatsInfo', { booked: slot.booked, capacity: slot.capacity })}</p>}
        {custom && (
          <>
            <Alert variant="info">{t('agenda.customHelp')}</Alert>
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label={t('schedule.date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <TextField label={t('schedule.time')} type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
              <TextField label={t('schedule.durationMinutes')} type="number" min={10} max={240} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
            </div>
          </>
        )}
        <PatientPicker value={patient} onChange={setPatient} />
        <TextArea label={t('agenda.staffNote')} hint={t('agenda.staffNoteHint')} optional maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}
