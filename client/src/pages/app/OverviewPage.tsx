import { CalendarDays, Flag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Card, PageHeader } from '../../components/ui/Card';
import { useMyAppointments } from '../../features/appointments/api';
import type { Months } from '../../features/stats/api';
import { ClinicDashboard } from '../../features/stats/ClinicDashboard';
import { StatusBadge } from '../../features/appointments/StatusBadge';
import { useSettings } from '../../features/schedule/api';
import { fmtDateTime } from '../../lib/datetime';
import { useMyInvoices } from '../../features/billing/api';
import { useMyTreatment } from '../../features/treatment/api';
import { Progress } from '../../features/treatment/PlanView';
import { formatMoney } from '../../lib/money';

function ClientOverview() {
  const { t } = useTranslation();
  const { data } = useMyAppointments('upcoming');
  const next = data?.[0];
  const { data: settings } = useSettings();
  const { i18n } = useTranslation();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="p-5">
        <p className="text-sm font-medium text-slate-500">{t('dashboard.nextAppointment')}</p>
        {next ? (
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-lg font-semibold text-slate-900 first-letter:uppercase">{fmtDateTime(next.start, settings?.timezone ?? 'Africa/Tunis', i18n.language)}</p>
            <StatusBadge status={next.status} />
          </div>
        ) : (
          <p className="mt-2 text-slate-600">{t('appointments.noneUpcoming')}</p>
        )}
        <Link to="/app/appointments" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">{t('booking.myAppointments')}</Link>
      </Card>
      <Link to="/app/book" className="block rounded-2xl">
        <Card className="flex h-full items-center gap-4 bg-brand-700 p-5 text-white ring-brand-700 transition hover:bg-brand-800">
          <CalendarDays className="size-8 shrink-0" aria-hidden />
          <div>
            <p className="text-lg font-semibold">{t('booking.title')}</p>
            <p className="text-sm text-brand-100">{t('booking.intro')}</p>
          </div>
        </Card>
      </Link>
      <FollowUpCard />
      <BalanceCard />
    </div>
  );
}

/** Where the patient is in their treatment and what comes next. */
function FollowUpCard() {
  const { t } = useTranslation();
  const { data } = useMyTreatment();
  const plan = data?.plans.find((p) => p.status === 'active') ?? data?.plans[0];
  return (
    <Card className="space-y-3 p-5">
      <p className="text-sm font-medium text-slate-500">{t('treatment.myTitle')}</p>
      {!data ? (
        <p className="text-slate-400">…</p>
      ) : !plan ? (
        <p className="text-slate-600">{t('treatment.noPlanYet')}</p>
      ) : (
        <>
          <p className="font-semibold text-slate-900">{plan.title}</p>
          <Progress done={plan.sessionsDone} planned={plan.plannedSessions} />
          {plan.nextStep && (
            <p className="flex gap-2 text-sm text-slate-700">
              <Flag className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
              <span>
                <span className="font-medium">{t('treatment.nextStepLabel')} </span>
                {plan.nextStep}
              </span>
            </p>
          )}
        </>
      )}
      <Link to="/app/treatment" className="inline-block text-sm font-medium text-brand-700 hover:underline">{t('treatment.seeAll')}</Link>
    </Card>
  );
}

function BalanceCard() {
  const { t, i18n } = useTranslation();
  const { data } = useMyInvoices();
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-500">{t('billing.myBalance')}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${data && data.balance > 0 ? 'text-red-700' : 'text-slate-900'}`}>
        {data ? formatMoney(data.balance, i18n.language) : '…'}
      </p>
      <Link to="/app/bills" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">{t('billing.myTitle')}</Link>
    </Card>
  );
}

export function OverviewPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [months, setMonths] = useState<Months>(6);
  if (!user) return null;
  const isClient = user.role === 'client';
  return (
    <>
      <PageHeader title={t('dashboard.welcome', { name: user.firstName })} description={isClient ? t('dashboard.clientIntro') : t('dashboard.staffIntro')} />
      {isClient ? <ClientOverview /> : <ClinicDashboard months={months} onMonthsChange={setMonths} />}
    </>
  );
}
