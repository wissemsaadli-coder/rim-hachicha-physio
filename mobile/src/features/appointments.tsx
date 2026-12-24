import { fmtDateTime, fmtTime } from '@shared/datetime';
import { fullName } from '@shared/format';
import type { Appointment, PatientRef, Slot, User } from '@shared/types';
import { useRouter } from 'expo-router';
import { ClipboardPlus, FolderOpen, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/session/AuthContext';
import { Button, ButtonRow, Field } from '@/ui/controls';
import { Alert, Row, Sheet } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt, capitalize, ltr, own } from '@/ui/Txt';
import { AppointmentBadge } from './badges';
import { useAppointmentAction, useBookAppointment, useClock, useSaveStaffNote, type AppointmentAction } from './data';
import { PatientSearch } from './PatientSearch';

export const patientOf = (a: Appointment): PatientRef | null => (typeof a.patient === 'object' ? a.patient : null);

export function AppointmentRow({ appointment, onPress, withDate }: { appointment: Appointment; onPress: () => void; withDate?: boolean }) {
  const { tz, lang } = useClock();
  const patient = patientOf(appointment);
  const when = withDate ? capitalize(fmtDateTime(appointment.start, tz, lang)) : ltr(`${fmtTime(appointment.start, tz, lang)} – ${fmtTime(appointment.end, tz, lang)}`);
  return <Row title={patient ? fullName(patient) : '—'} subtitle={appointment.patientNote ? `${when}\n« ${own(appointment.patientNote)} »` : when} end={<AppointmentBadge status={appointment.status} />} onPress={onPress} />;
}

/** One appointment for the team: who, when, and what can be done with it now. Mounted each time it opens. */
export function AppointmentSheet({ appointment: a, declining, onClose }: { appointment: Appointment; declining?: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { can } = useAuth();
  const { tz, lang } = useClock();
  const action = useAppointmentAction();
  const saveNote = useSaveStaffNote();
  const [mode, setMode] = useState<'view' | 'decline' | 'cancel'>(declining ? 'decline' : 'view');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState(a.staffNote ?? '');
  const [savedNote, setSavedNote] = useState(a.staffNote ?? '');

  const patient = patientOf(a);
  const patientId = patient?.id ?? patient?._id;
  const [started] = useState(() => new Date(a.start).getTime() <= Date.now());
  const canWrite = can('appointments.write');
  const canRecord = can('sessions.write') && Boolean(patientId) && started && (a.status === 'confirmed' || a.status === 'completed');

  const run = async (input: AppointmentAction) => {
    try {
      await action.mutateAsync(input);
      onClose();
    } catch {
      /* shown */
    }
  };
  const go = (navigate: () => void) => {
    onClose();
    navigate();
  };

  const footer =
    mode !== 'view' ? (
      <ButtonRow>
        <Button grow variant="secondary" title={t('common.back')} onPress={() => setMode('view')} />
        <Button
          grow
          variant="danger"
          loading={action.isPending}
          title={mode === 'decline' ? t('agenda.decline') : t('appointments.confirmCancel')}
          onPress={() => void run({ id: a.id, action: mode, reason: reason.trim() || undefined })}
        />
      </ButtonRow>
    ) : (
      <View style={{ gap: 10 }}>
        {canRecord ? (
          <Button
            icon={ClipboardPlus}
            title={t('treatment.recordSession')}
            onPress={() => go(() => router.push({ pathname: '/team/session', params: { patientId: patientId!, appointmentId: a.id, start: a.start } }))}
          />
        ) : null}
        {canWrite && a.status === 'requested' ? (
          <ButtonRow>
            <Button grow variant="secondary" title={t('agenda.decline')} onPress={() => setMode('decline')} />
            <Button grow title={t('agenda.approve')} loading={action.isPending} onPress={() => void run({ id: a.id, action: 'approve' })} />
          </ButtonRow>
        ) : null}
        {canWrite && a.status === 'confirmed' && !started ? <Button variant="secondary" title={t('appointments.cancelTitle')} onPress={() => setMode('cancel')} /> : null}
        {canWrite && started && ['confirmed', 'completed', 'no_show'].includes(a.status) ? (
          <ButtonRow>
            <Button grow small variant="secondary" disabled={a.status === 'no_show' || action.isPending} title={t('agenda.markNoShow')} onPress={() => void run({ id: a.id, action: 'outcome', status: 'no_show' })} />
            <Button grow small variant="secondary" disabled={a.status === 'completed' || action.isPending} title={t('agenda.markCompleted')} onPress={() => void run({ id: a.id, action: 'outcome', status: 'completed' })} />
          </ButtonRow>
        ) : null}
      </View>
    );

  return (
    <Sheet open onClose={onClose} title={patient ? fullName(patient) : t('agenda.appointment')} footer={footer}>
      {action.isError ? <Alert tone="error">{errorMessage(t, action.error)}</Alert> : null}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Txt color={C.text}>
            {capitalize(fmtDateTime(a.start, tz, lang))} – {fmtTime(a.end, tz, lang)}
          </Txt>
          <Txt variant="small">
            {t('agenda.source')} : {a.source === 'staff' ? t('agenda.sourceStaff') : t('agenda.sourcePatient')}
            {a.outsideSchedule ? ` · ${t('agenda.outsideSchedule')}` : ''}
          </Txt>
        </View>
        <AppointmentBadge status={a.status} />
      </View>
      {mode === 'view' ? (
        <>
          <ButtonRow>
            {patient?.phone ? <Button grow small variant="secondary" icon={Phone} title={t('app.call')} onPress={() => void Linking.openURL(`tel:${patient.phone}`)} /> : null}
            {patientId && can('patients.read') ? (
              <Button grow small variant="secondary" icon={FolderOpen} title={t('agenda.openFile')} onPress={() => go(() => router.push({ pathname: '/team/patient/[id]', params: { id: patientId } }))} />
            ) : null}
          </ButtonRow>
          {a.patientNote ? (
            <View>
              <Txt variant="strong">{t('agenda.patientNote')}</Txt>
              <Txt>{own(a.patientNote)}</Txt>
            </View>
          ) : null}
          {canWrite ? (
            <View style={{ gap: 8 }}>
              <Field label={t('agenda.staffNote')} hint={t('agenda.staffNoteHint')} multiline maxLength={1000} value={note} onChangeText={setNote} />
              {saveNote.isError ? <Alert tone="error">{errorMessage(t, saveNote.error)}</Alert> : null}
              {note.trim() !== savedNote.trim() ? (
                <Button small variant="secondary" title={t('common.save')} loading={saveNote.isPending} onPress={() => saveNote.mutate({ id: a.id, staffNote: note }, { onSuccess: () => setSavedNote(note) })} />
              ) : null}
            </View>
          ) : a.staffNote ? (
            <Txt>{own(a.staffNote)}</Txt>
          ) : null}
        </>
      ) : (
        <Field label={t('appointments.reason')} hint={t('agenda.reasonHint')} optional maxLength={300} value={reason} onChangeText={setReason} autoFocus />
      )}
    </Sheet>
  );
}

/** Books a patient into a slot, confirmed at once. Mounted each time it opens. */
export function BookSheet({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const { t } = useTranslation();
  const { tz, lang } = useClock();
  const book = useBookAppointment();
  const [patient, setPatient] = useState<User | null>(null);
  const [note, setNote] = useState('');

  const submit = async () => {
    if (!patient) return;
    try {
      await book.mutateAsync({ patientId: patient.id, start: slot.start, staffNote: note.trim() || undefined });
      onClose();
    } catch {
      /* shown */
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={patient ? t('app.bookPatient') : t('app.choosePatient')}
      footer={patient ? <Button title={t('agenda.book')} loading={book.isPending} onPress={() => void submit()} /> : undefined}
    >
      <View>
        <Txt color={C.text}>{capitalize(fmtDateTime(slot.start, tz, lang))}</Txt>
        <Txt variant="small">{t('agenda.seatsInfo', { booked: slot.booked, capacity: slot.capacity })}</Txt>
      </View>
      {book.isError ? <Alert tone="error">{errorMessage(t, book.error)}</Alert> : null}
      {patient ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt variant="heading" style={{ flex: 1 }}>
              {fullName(patient)}
            </Txt>
            <Button small variant="plain" title={t('app.changePatient')} onPress={() => setPatient(null)} />
          </View>
          <Field label={t('agenda.staffNote')} hint={t('agenda.staffNoteHint')} optional multiline maxLength={1000} value={note} onChangeText={setNote} />
        </>
      ) : (
        <PatientSearch onPick={setPatient} />
      )}
    </Sheet>
  );
}
