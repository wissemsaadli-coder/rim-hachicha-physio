import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { TextArea } from '../../components/ui/TextArea';
import { fmtDateTime, fmtTime } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import type { Appointment, PatientRef } from '../../lib/types';
import { useAppointmentAction, useUpdateStaffNote } from './api';
import { StatusBadge } from './StatusBadge';
import { SessionFormModal } from '../treatment/SessionFormModal';
import { useSettings } from '../schedule/api';

export function patientOf(a: Appointment): PatientRef | null {
  return typeof a.patient === 'object' ? a.patient : null;
}

export function AppointmentModal({ appointment, onClose, timezone }: { appointment: Appointment | null; onClose: () => void; timezone: string }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const action = useAppointmentAction();
  const saveNote = useUpdateStaffNote();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'view' | 'decline' | 'cancel'>('view');
  const [recording, setRecording] = useState(false);
  const { data: settings } = useSettings();

  useEffect(() => {
    if (!appointment) return;
    setReason('');
    setNote(appointment.staffNote ?? '');
    setMode('view');
    setRecording(false);
    action.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointment?.id]);

  if (!appointment) return null;
  const a = appointment;
  const p = patientOf(a);
  const canWrite = can('appointments.write');
  const started = new Date(a.start).getTime() <= Date.now();
  const run = async (kind: 'approve' | 'decline' | 'cancel' | 'outcome', status?: 'completed' | 'no_show') => {
    try {
      await action.mutateAsync({ id: a.id, action: kind, reason, status });
      onClose();
    } catch {
      /* shown */
    }
  };

  const patientId = p?.id ?? p?._id;
  const canRecord = can('sessions.write') && Boolean(patientId) && ['confirmed', 'completed'].includes(a.status) && started;

  if (recording && patientId) {
    return (
      <SessionFormModal
        open
        onClose={onClose}
        patientId={patientId}
        timezone={timezone}
        defaultDuration={settings?.sessionDurationMinutes ?? 60}
        appointment={a}
      />
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={p ? `${p.firstName} ${p.lastName}` : t('agenda.appointment')}
      footer={
        canWrite && mode === 'view' ? (
          <div className="flex w-full flex-wrap justify-end gap-2">
            {a.status === 'requested' && (
              <>
                <Button variant="secondary" onClick={() => setMode('decline')}>{t('agenda.decline')}</Button>
                <Button onClick={() => run('approve')} loading={action.isPending}>{t('agenda.approve')}</Button>
              </>
            )}
            {a.status === 'confirmed' && !started && <Button variant="secondary" onClick={() => setMode('cancel')}>{t('appointments.cancel')}</Button>}
            {['confirmed', 'completed', 'no_show'].includes(a.status) && started && (
              <>
                <Button variant="secondary" onClick={() => run('outcome', 'no_show')} disabled={a.status === 'no_show'}>{t('agenda.markNoShow')}</Button>
                <Button variant={canRecord ? 'secondary' : 'primary'} onClick={() => run('outcome', 'completed')} disabled={a.status === 'completed'}>{t('agenda.markCompleted')}</Button>
              </>
            )}
            {canRecord && <Button onClick={() => setRecording(true)}>{t('treatment.recordSession')}</Button>}
          </div>
        ) : canWrite ? (
          <>
            <Button variant="secondary" onClick={() => setMode('view')}>{t('common.back')}</Button>
            <Button variant="danger" loading={action.isPending} onClick={() => run(mode === 'decline' ? 'decline' : 'cancel')}>
              {mode === 'decline' ? t('agenda.decline') : t('appointments.confirmCancel')}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {action.isError && <Alert variant="error">{errorMessage(t, action.error)}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={a.status} />
          <span className="text-sm text-slate-700 first-letter:uppercase">
            {fmtDateTime(a.start, timezone, i18n.language)} – {fmtTime(a.end, timezone, i18n.language)}
          </span>
        </div>
        {p && (
          <p className="text-sm text-slate-600">
            <bdi dir="ltr">{[p.phone, p.email].filter(Boolean).join(' · ')}</bdi>
            {(p.id ?? p._id) && (
              <Link to={`/app/clients/${p.id ?? p._id}`} className="ms-3 font-medium text-brand-700 hover:underline">{t('agenda.openFile')}</Link>
            )}
          </p>
        )}
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="text-slate-500">{t('agenda.source')}</dt>
            <dd className="text-slate-800">{a.source === 'staff' ? t('agenda.sourceStaff') : t('agenda.sourcePatient')}{a.outsideSchedule ? ` · ${t('agenda.outsideSchedule')}` : ''}</dd>
          </div>
          {a.patientNote && (
            <div>
              <dt className="text-slate-500">{t('agenda.patientNote')}</dt>
              <dd className="whitespace-pre-wrap text-slate-800">{a.patientNote}</dd>
            </div>
          )}
          {a.decisionReason && (
            <div>
              <dt className="text-slate-500">{t('appointments.reason')}</dt>
              <dd className="text-slate-800">{a.decisionReason}</dd>
            </div>
          )}
        </dl>

        {mode === 'view' && canWrite && (
          <div>
            <TextArea label={t('agenda.staffNote')} hint={t('agenda.staffNoteHint')} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            {note !== (a.staffNote ?? '') && (
              <Button size="sm" variant="secondary" className="mt-2" loading={saveNote.isPending} onClick={() => saveNote.mutate({ id: a.id, staffNote: note })}>
                {t('common.save')}
              </Button>
            )}
          </div>
        )}
        {mode === 'view' && !canWrite && a.staffNote && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{a.staffNote}</p>}
        {mode !== 'view' && (
          <TextArea label={t('appointments.reason')} hint={t('agenda.reasonHint')} optional maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        )}
      </div>
    </Modal>
  );
}
