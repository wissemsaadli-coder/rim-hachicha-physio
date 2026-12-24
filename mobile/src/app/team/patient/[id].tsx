import { formatDate, fullName } from '@shared/format';
import { formatMoney } from '@shared/money';
import type { Appointment, TreatmentPlan } from '@shared/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DateTime } from 'luxon';
import { CalendarDays, ClipboardList, Mail, Phone, Receipt } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { AppointmentSheet } from '@/features/appointments';
import { AppointmentBadge } from '@/features/badges';
import { BillRows } from '@/features/bills';
import { useClock, useInvoices, usePatient, usePatientAppointments, usePlans, useSaveNextStep, useSessions } from '@/features/data';
import { PlanCard, SessionCards } from '@/features/treatment';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/session/AuthContext';
import { Button, ButtonRow, Field, Segments } from '@/ui/controls';
import { Alert, Badge, Card, Empty, Loaded, Row, Rows, Screen, Sheet } from '@/ui/layout';
import { Txt, capitalize, ltr } from '@/ui/Txt';
import { fmtDateTime } from '@shared/datetime';

type Tab = 'treatment' | 'sessions' | 'appointments' | 'bills';

/** A patient's file, each part shown only to those allowed to see it. */
export default function PatientFile() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useAuth();
  const { lang } = useClock();
  const query = usePatient(id);
  const all: { value: Tab; label: string; show: boolean }[] = [
    { value: 'treatment', label: t('treatment.tabTreatment'), show: can('sessions.read') },
    { value: 'sessions', label: t('treatment.tabSessions'), show: can('sessions.read') },
    { value: 'appointments', label: t('app.tabs.appointments'), show: can('appointments.read') },
    { value: 'bills', label: t('app.tabs.bills'), show: can('billing.read') },
  ];
  const tabs = all.filter((x) => x.show);
  const [tab, setTab] = useState<Tab | undefined>(tabs[0]?.value);

  return (
    <Screen>
      <Loaded query={query}>
        {(p) => (
          <Card>
            <Txt variant="title">{fullName(p)}</Txt>
            {p.dateOfBirth ? (
              <Txt variant="small">
                {t('users.dateOfBirth')} : {formatDate(p.dateOfBirth, lang, { timeZone: 'UTC' })}
              </Txt>
            ) : null}
            {p.selfRegistered ? <Badge tone="gray">{t('users.selfRegistered')}</Badge> : null}
            {!p.isActive ? <Badge tone="red">{t('common.inactive')}</Badge> : null}
            <ButtonRow>
              {p.phone ? <Button grow small variant="secondary" icon={Phone} title={ltr(p.phone)} onPress={() => void Linking.openURL(`tel:${p.phone}`)} /> : null}
              {p.email ? <Button grow small variant="secondary" icon={Mail} title={t('users.email')} onPress={() => void Linking.openURL(`mailto:${p.email}`)} /> : null}
            </ButtonRow>
          </Card>
        )}
      </Loaded>
      {tab && tabs.length > 1 ? <Segments options={tabs} value={tab} onChange={setTab} /> : null}
      {tab === 'treatment' ? <Treatment patientId={id} /> : null}
      {tab === 'sessions' ? <Sessions patientId={id} /> : null}
      {tab === 'appointments' ? <Appointments patientId={id} /> : null}
      {tab === 'bills' ? <Bills patientId={id} /> : null}
    </Screen>
  );
}

function Treatment({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const query = usePlans(patientId);
  const [editing, setEditing] = useState<TreatmentPlan | null>(null);
  return (
    <>
      <Loaded query={query}>
        {(plans) =>
          plans.length === 0 ? (
            <Empty icon={ClipboardList} text={t('treatment.noPlans')} />
          ) : (
            plans.map((p) => <PlanCard key={p.id} plan={p} onEditNextStep={can('sessions.write') ? () => setEditing(p) : undefined} />)
          )
        }
      </Loaded>
      {editing ? <NextStepSheet plan={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function NextStepSheet({ plan, onClose }: { plan: TreatmentPlan; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveNextStep();
  const [text, setText] = useState(plan.nextStep ?? '');
  return (
    <Sheet
      open
      onClose={onClose}
      title={t('app.editNextStep')}
      footer={<Button title={t('common.save')} loading={save.isPending} onPress={() => save.mutate({ planId: plan.id, nextStep: text.trim() }, { onSuccess: onClose })} />}
    >
      {save.isError ? <Alert tone="error">{errorMessage(t, save.error)}</Alert> : null}
      <Field label={t('treatment.nextStep')} hint={t('treatment.nextStepHint')} multiline maxLength={1000} value={text} onChangeText={setText} autoFocus />
    </Sheet>
  );
}

function Sessions({ patientId }: { patientId: string }) {
  const router = useRouter();
  const { can } = useAuth();
  const query = useSessions(patientId);
  return (
    <Loaded query={query}>
      {(sessions) => (
        <SessionCards sessions={sessions} onEdit={can('sessions.write') ? (s) => router.push({ pathname: '/team/session', params: { patientId, sessionId: s.id, start: s.date } }) : undefined} />
      )}
    </Loaded>
  );
}

function Appointments({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const { tz, lang } = useClock();
  const now = DateTime.now().setZone(tz);
  const query = usePatientAppointments(patientId, now.minus({ years: 2 }).toISODate()!, now.plus({ months: 6 }).toISODate()!);
  const [open, setOpen] = useState<Appointment | null>(null);
  return (
    <>
      <Loaded query={query}>
        {(items) =>
          items.length === 0 ? (
            <Empty icon={CalendarDays} text={t('treatment.noAppointments')} />
          ) : (
            <Card flush>
              <Rows>
                {items.map((a) => (
                  <Row key={a.id} title={capitalize(fmtDateTime(a.start, tz, lang))} end={<AppointmentBadge status={a.status} />} onPress={() => setOpen(a)} />
                ))}
              </Rows>
            </Card>
          )
        }
      </Loaded>
      {open ? <AppointmentSheet key={open.id} appointment={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Bills({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { lang } = useClock();
  const query = useInvoices({ patientId });
  return (
    <Loaded query={query}>
      {({ pages }) => {
        const items = pages.flatMap((p) => p.items);
        if (!items.length) return <Empty icon={Receipt} text={t('billing.empty')} />;
        return (
          <>
            <Txt variant="strong">{t('billing.patientBalance', { amount: formatMoney(pages[0]!.totals.balance, lang) })}</Txt>
            <BillRows items={items} onOpen={(id) => router.push({ pathname: '/team/bill/[id]', params: { id } })} />
            {query.hasNextPage ? <Button small variant="secondary" title={t('app.loadMore')} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}
