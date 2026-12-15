import { ClipboardPlus, FilePlus2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { cn } from '../../lib/cn';
import { fmtDateTime } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/money';
import type { Appointment, TreatmentPlan, TreatmentSession, User } from '../../lib/types';
import { usePatientAppointments } from '../appointments/api';
import { StatusBadge } from '../appointments/StatusBadge';
import { useInvoices } from '../billing/api';
import { InvoiceFormModal } from '../billing/InvoiceFormModal';
import { InvoiceList } from '../billing/InvoiceList';
import { useSettings } from '../schedule/api';
import { useDeletePlan, useDeleteSession, usePlans, useSessions } from './api';
import { PlanFormModal } from './PlanFormModal';
import { PlanStatusBadge, PlanView } from './PlanView';
import { SessionFormModal } from './SessionFormModal';
import { SessionList } from './SessionList';

type Tab = 'treatment' | 'sessions' | 'appointments' | 'bills';

function Loading() {
  const { t } = useTranslation();
  return (
    <div className="flex justify-center p-10 text-brand-700">
      <Spinner className="size-6" label={t('common.loading')} />
    </div>
  );
}

/** Confirmation dialog for a delete, with the API error shown in place. */
function ConfirmDelete({ open, text, onClose, onConfirm, pending, error }: { open: boolean; text: ReactNode; onClose: () => void; onConfirm: () => void; pending: boolean; error: unknown }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={t('common.delete')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={pending} onClick={onConfirm}>
            {t('common.delete')}
          </Button>
        </>
      }
    >
      {error ? (
        <Alert variant="error" className="mb-3">
          {errorMessage(t, error)}
        </Alert>
      ) : null}
      <p className="text-sm text-slate-600">{text}</p>
    </Modal>
  );
}

function TreatmentTab({ patient }: { patient: User }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data: plans, isLoading, isError, error } = usePlans(patient.id);
  const remove = useDeletePlan();
  const [editing, setEditing] = useState<TreatmentPlan | null | 'new'>(null);
  const [deleting, setDeleting] = useState<TreatmentPlan | null>(null);
  const canWrite = can('sessions.write');

  if (isLoading) return <Loading />;
  if (isError) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  return (
    <div className="space-y-6">
      {canWrite && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden />
            {t('treatment.newPlan')}
          </Button>
        </div>
      )}
      {plans?.length === 0 && <Card className="p-10 text-center text-sm text-slate-500">{t('treatment.noPlans')}</Card>}
      {plans?.map((plan) => (
        <Card key={plan.id}>
          <CardHeader
            title={plan.title}
            actions={
              <div className="flex items-center gap-2">
                <PlanStatusBadge status={plan.status} />
                {canWrite && (
                  <>
                    <button type="button" onClick={() => setEditing(plan)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={t('common.edit')}>
                      <Pencil className="size-4" />
                    </button>
                    {plan.sessionsDone === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          remove.reset();
                          setDeleting(plan);
                        }}
                        className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            }
          />
          <div className="p-5 sm:p-6">
            <PlanView plan={plan} showPrivate />
          </div>
        </Card>
      ))}
      <PlanFormModal open={editing !== null} onClose={() => setEditing(null)} patientId={patient.id} plan={editing === 'new' ? null : editing} />
      <ConfirmDelete
        open={deleting !== null}
        text={t('treatment.deletePlanConfirm', { title: deleting?.title })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(deleting!.id);
            setDeleting(null);
          } catch {
            /* shown */
          }
        }}
      />
    </div>
  );
}

function SessionsTab({ patient }: { patient: User }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { data: settings } = useSettings();
  const { data: sessions, isLoading, isError, error } = useSessions(patient.id);
  const { data: plans } = usePlans(patient.id);
  const remove = useDeleteSession();
  const [editing, setEditing] = useState<TreatmentSession | null | 'new'>(null);
  const [deleting, setDeleting] = useState<TreatmentSession | null>(null);
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const canWrite = can('sessions.write');

  return (
    <Card>
      <CardHeader
        title={t('treatment.sessionsTitle')}
        description={sessions ? t('treatment.sessionsDone', { count: sessions.length }) : undefined}
        actions={
          canWrite && (
            <Button size="sm" onClick={() => setEditing('new')}>
              <ClipboardPlus className="size-4" aria-hidden />
              {t('treatment.recordSession')}
            </Button>
          )
        }
      />
      {isLoading ? (
        <Loading />
      ) : isError ? (
        <div className="p-4">
          <Alert variant="error">{errorMessage(t, error)}</Alert>
        </div>
      ) : (
        <SessionList
          sessions={sessions ?? []}
          plans={plans}
          timezone={tz}
          showPrivate
          onEdit={canWrite ? (s) => setEditing(s) : undefined}
          onDelete={
            canWrite
              ? (s) => {
                  remove.reset();
                  setDeleting(s);
                }
              : undefined
          }
        />
      )}
      <SessionFormModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        patientId={patient.id}
        timezone={tz}
        defaultDuration={settings?.sessionDurationMinutes ?? 60}
        session={editing === 'new' ? null : editing}
      />
      <ConfirmDelete
        open={deleting !== null}
        text={deleting ? t('treatment.deleteSessionConfirm', { date: fmtDateTime(deleting.date, tz, i18n.language) }) : ''}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(deleting!.id);
            setDeleting(null);
          } catch {
            /* shown */
          }
        }}
      />
    </Card>
  );
}

function AppointmentsTab({ patient }: { patient: User }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { data: settings } = useSettings();
  const { data, isLoading, isError, error } = usePatientAppointments(patient.id);
  const { data: sessions } = useSessions(patient.id, can('sessions.read'));
  const [recording, setRecording] = useState<Appointment | null>(null);
  const tz = settings?.timezone ?? 'Africa/Tunis';
  const recorded = new Set(sessions?.map((s) => s.appointment).filter(Boolean));
  const now = Date.now();

  return (
    <Card>
      <CardHeader title={t('treatment.tabAppointments')} />
      {isLoading ? (
        <Loading />
      ) : isError ? (
        <div className="p-4">
          <Alert variant="error">{errorMessage(t, error)}</Alert>
        </div>
      ) : !data?.length ? (
        <p className="p-5 text-sm text-slate-500">{t('treatment.noAppointments')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.map((a) => {
            const canRecord =
              can('sessions.write') && ['confirmed', 'completed'].includes(a.status) && new Date(a.start).getTime() <= now && !recorded.has(a.id);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
                <p className="min-w-0 flex-1 text-sm font-medium text-slate-900 first-letter:uppercase">{fmtDateTime(a.start, tz, i18n.language)}</p>
                <StatusBadge status={a.status} />
                {recorded.has(a.id) && <span className="text-xs text-emerald-700">{t('treatment.sessionRecorded')}</span>}
                {canRecord && (
                  <Button size="sm" variant="secondary" onClick={() => setRecording(a)}>
                    <ClipboardPlus className="size-4" aria-hidden />
                    {t('treatment.recordSession')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <SessionFormModal
        open={recording !== null}
        onClose={() => setRecording(null)}
        patientId={patient.id}
        timezone={tz}
        defaultDuration={settings?.sessionDurationMinutes ?? 60}
        appointment={recording}
      />
    </Card>
  );
}

function BillsTab({ patient }: { patient: User }) {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useInvoices({ patientId: patient.id, limit: 100 });
  const [creating, setCreating] = useState(false);

  return (
    <Card>
      <CardHeader
        title={t('billing.title')}
        description={data ? t('billing.patientBalance', { amount: formatMoney(data.totals.balance, i18n.language) }) : undefined}
        actions={
          can('billing.write') && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <FilePlus2 className="size-4" aria-hidden />
              {t('billing.newInvoice')}
            </Button>
          )
        }
      />
      {isLoading ? (
        <Loading />
      ) : isError ? (
        <div className="p-4">
          <Alert variant="error">{errorMessage(t, error)}</Alert>
        </div>
      ) : !data?.items.length ? (
        <p className="p-5 text-sm text-slate-500">{t('billing.empty')}</p>
      ) : (
        <InvoiceList items={data.items} basePath="/app/billing" />
      )}
      <InvoiceFormModal open={creating} onClose={() => setCreating(false)} patient={patient} onSaved={(inv) => navigate(`/app/billing/${inv.id}`)} />
    </Card>
  );
}

/** The patient file seen by the team: treatment process, sessions, appointments, bills. */
export function PatientFile({ patient }: { patient: User }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const baseId = useId();
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: 'treatment', label: t('treatment.tabTreatment'), show: can('sessions.read') },
    { id: 'sessions', label: t('treatment.tabSessions'), show: can('sessions.read') },
    { id: 'appointments', label: t('treatment.tabAppointments'), show: can('appointments.read') },
    { id: 'bills', label: t('billing.title'), show: can('billing.read') },
  ];
  const visible = tabs.filter((x) => x.show);
  const [tab, setTab] = useState<Tab | undefined>(visible[0]?.id);
  if (!visible.length || !tab) return null;

  const onKey = (e: KeyboardEvent, index: number) => {
    const rtl = document.documentElement.dir === 'rtl';
    const next = e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : e.key === (rtl ? 'ArrowRight' : 'ArrowLeft') ? -1 : 0;
    if (!next) return;
    e.preventDefault();
    const target = visible[(index + next + visible.length) % visible.length]!;
    setTab(target.id);
    document.getElementById(`${baseId}-tab-${target.id}`)?.focus();
  };

  return (
    <section className="mt-8" aria-label={t('treatment.patientFile')}>
      <div role="tablist" aria-label={t('treatment.patientFile')} className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {visible.map((x, i) => (
          <button
            key={x.id}
            id={`${baseId}-tab-${x.id}`}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            aria-controls={`${baseId}-panel`}
            tabIndex={tab === x.id ? 0 : -1}
            onClick={() => setTab(x.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
              tab === x.id ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'treatment' && <TreatmentTab patient={patient} />}
        {tab === 'sessions' && <SessionsTab patient={patient} />}
        {tab === 'appointments' && <AppointmentsTab patient={patient} />}
        {tab === 'bills' && <BillsTab patient={patient} />}
      </div>
    </section>
  );
}
