import { AlertTriangle, CalendarCheck, FileClock, Inbox, Receipt, UserCog, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Card, CardHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { fmtTime } from '../../lib/datetime';
import { errorMessage } from '../../lib/errors';
import { fullName, localeFor } from '../../lib/format';
import { formatMoney } from '../../lib/money';
import { StatusBadge } from '../appointments/StatusBadge';
import { useUsers } from '../users/api';
import { useOverviewStats, type Months, type OverviewStats, type WeekLoad } from './api';
import { BarChart } from './BarChart';

function Tile({ label, value, hint, to, icon: Icon, tone = 'brand' }: { label: string; value: ReactNode; hint?: ReactNode; to: string; icon: typeof Users; tone?: 'brand' | 'red' }) {
  return (
    <Link to={to} className="block rounded-2xl focus-visible:outline-2">
      <Card className="flex h-full flex-col items-start gap-3 p-4 transition hover:shadow-md sm:flex-row sm:gap-4 sm:p-5">
        <span className={tone === 'red' ? 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700' : 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700'}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-lg font-bold tabular-nums break-words text-slate-900 sm:text-2xl">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
      </Card>
    </Link>
  );
}

function percent(part: number, whole: number) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** Seats used against seats offered, as a labelled meter. */
function Load({ label, load }: { label: string; load: WeekLoad }) {
  const { t, i18n } = useTranslation();
  const pct = percent(load.booked, load.capacity);
  const fmt = new Intl.NumberFormat(localeFor(i18n.language), { style: 'percent', maximumFractionDigits: 0 });
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">{load.capacity > 0 ? fmt.format(Math.min(pct, 100) / 100) : '—'}</span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(pct, 100)}
        aria-valuetext={t('stats.seatsUsed', { count: load.booked, capacity: load.capacity })}
      >
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {load.capacity > 0 ? t('stats.seatsUsed', { count: load.booked, capacity: load.capacity }) : t('stats.noSlots')}
      </p>
    </div>
  );
}

function TodayCard({ data, timezone }: { data: NonNullable<OverviewStats['appointments']>; timezone: string }) {
  const { t, i18n } = useTranslation();
  return (
    <Card>
      <CardHeader
        title={t('stats.today')}
        description={t('stats.todayCount', { count: data.today.length })}
        actions={
          <Link to="/app/agenda" className="text-sm font-medium text-brand-700 hover:underline">
            {t('stats.openAgenda')}
          </Link>
        }
      />
      {data.today.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">{t('stats.todayEmpty')}</p>
      ) : (
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
          {data.today.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-2.5 sm:px-6">
              <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-slate-900">{fmtTime(a.start, timezone, i18n.language)}</span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {a.patient ? (
                  <Link to={`/app/clients/${a.patient.id}`} className="text-slate-800 hover:text-brand-700 hover:underline">
                    {fullName(a.patient)}
                  </Link>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </span>
              <StatusBadge status={a.status} />
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-4 border-t border-slate-100 px-5 py-4 sm:px-6">
        <Load label={t('stats.thisWeek')} load={data.thisWeek} />
        <Load label={t('stats.nextWeek')} load={data.nextWeek} />
      </div>
    </Card>
  );
}

function ChartCard({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="px-5 py-4 sm:px-6">{children}</div>
    </Card>
  );
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function ClinicDashboard({ months, onMonthsChange }: { months: Months; onMonthsChange: (m: Months) => void }) {
  const { t, i18n } = useTranslation();
  const { can, user } = useAuth();
  const lang = i18n.language;
  const { data, isLoading, isError, error, isFetching } = useOverviewStats(months);
  const team = useUsers({ role: 'staff', limit: 1 }, user?.role === 'admin');
  const money = (v: number) => formatMoney(v, lang);
  // Short axis labels in dinars ("2,5 k DT") keep the scale readable.
  const moneyAxis = (v: number) =>
    new Intl.NumberFormat(localeFor(lang), { style: 'currency', currency: 'TND', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(v / 1000);
  const count = (v: number) => new Intl.NumberFormat(localeFor(lang)).format(v);
  const pctFmt = new Intl.NumberFormat(localeFor(lang), { style: 'percent', maximumFractionDigits: 0 });

  if (isLoading) {
    return (
      <div className="flex justify-center p-10 text-brand-700">
        <Spinner className="size-6" label={t('common.loading')} />
      </div>
    );
  }
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  const { appointments, billing, patients, treatment } = data;
  const hasCharts = Boolean(appointments || billing || patients || treatment);
  const visits = appointments ? sum(appointments.monthly.completed) + sum(appointments.monthly.noShow) : 0;
  const noShowRate = appointments && visits > 0 ? sum(appointments.monthly.noShow) / visits : null;
  const latestPain = treatment?.monthlyPainDrop.filter((v): v is number => v !== null).at(-1);
  const maxInjury = Math.max(1, ...(treatment?.byInjury.map((b) => b.plans) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
        {appointments && (
          <>
            <Tile label={t('stats.todayTile')} value={appointments.today.length} to="/app/agenda" icon={CalendarCheck} />
            <Tile label={t('dashboard.pendingCard')} value={appointments.pendingRequests} to="/app/agenda" icon={Inbox} />
          </>
        )}
        {patients && <Tile label={t('dashboard.clientsCard')} value={patients.active} to="/app/clients" icon={Users} />}
        {billing && (
          <Tile
            label={t('billing.totalBalance')}
            value={money(billing.outstanding.amount)}
            hint={billing.overdue.count > 0 ? t('stats.overdueHint', { amount: money(billing.overdue.amount), count: billing.overdue.count }) : t('stats.openBills', { count: billing.outstanding.count })}
            to="/app/billing"
            icon={billing.overdue.count > 0 ? AlertTriangle : Receipt}
            tone={billing.overdue.count > 0 ? 'red' : 'brand'}
          />
        )}
        {billing && billing.unbilledSessions > 0 && <Tile label={t('stats.unbilled')} value={billing.unbilledSessions} to="/app/billing" icon={FileClock} />}
        {user?.role === 'admin' && <Tile label={t('dashboard.teamCard')} value={team.data?.total ?? '…'} to="/app/team" icon={UserCog} />}
      </div>

      {hasCharts && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{t('stats.trends')}</h2>
          <div className="flex items-center gap-2">
            {isFetching && <Spinner className="size-4 text-slate-400" />}
            <label className="flex items-center gap-2 text-sm text-slate-600">
              {t('stats.period')}
              <select
                value={months}
                onChange={(e) => onMonthsChange(Number(e.target.value) as Months)}
                className="h-9 rounded-lg border-0 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600"
              >
                {([3, 6, 12] as const).map((m) => (
                  <option key={m} value={m}>
                    {t('stats.lastMonths', { count: m })}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {appointments && <TodayCard data={appointments} timezone={data.timezone} />}

        {billing && (
          <ChartCard title={t('stats.revenue')} description={t('stats.revenueHelp', { billed: money(sum(billing.monthly.billed)), received: money(sum(billing.monthly.received)) })}>
            <BarChart
              title={t('stats.revenue')}
              months={data.months}
              format={money}
              formatAxis={moneyAxis}
              series={[
                { key: 'billed', label: t('stats.billed'), values: billing.monthly.billed, color: 'primary' },
                { key: 'received', label: t('stats.received'), values: billing.monthly.received, color: 'secondary' },
              ]}
            />
          </ChartCard>
        )}

        {appointments && (
          <ChartCard
            title={t('stats.visits')}
            description={noShowRate === null ? t('stats.visitsEmpty') : t('stats.noShowRate', { rate: pctFmt.format(noShowRate) })}
          >
            <BarChart
              title={t('stats.visits')}
              months={data.months}
              format={count}
              series={[
                { key: 'completed', label: t('stats.completed'), values: appointments.monthly.completed, color: 'primary' },
                { key: 'noShow', label: t('stats.noShow'), values: appointments.monthly.noShow, color: 'secondary' },
              ]}
            />
          </ChartCard>
        )}

        {treatment && (
          <ChartCard
            title={t('stats.sessions')}
            description={latestPain === undefined ? t('stats.activePlans', { count: treatment.activePlans }) : t('stats.painRelief', { value: latestPain.toLocaleString(localeFor(lang)), count: treatment.activePlans })}
          >
            <BarChart
              title={t('stats.sessions')}
              months={data.months}
              format={count}
              series={[{ key: 'sessions', label: t('stats.sessionsSeries'), values: treatment.monthlySessions, color: 'primary' }]}
            />
          </ChartCard>
        )}

        {patients && (
          <ChartCard title={t('stats.newPatients')} description={t('stats.newPatientsHelp', { count: sum(patients.monthlyNew) })}>
            <BarChart
              title={t('stats.newPatients')}
              months={data.months}
              format={count}
              series={[{ key: 'new', label: t('stats.newPatientsSeries'), values: patients.monthlyNew, color: 'primary' }]}
            />
          </ChartCard>
        )}

        {billing && (
          <Card>
            <CardHeader title={t('stats.topDebtors')} description={t('stats.topDebtorsHelp')} />
            {billing.topDebtors.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">{t('stats.nothingOwed')}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {billing.topDebtors.map((d) => (
                  <li key={d.patient.id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                    <div className="min-w-0">
                      <Link to={`/app/clients/${d.patient.id}`} className="block truncate text-sm font-medium text-slate-800 hover:text-brand-700 hover:underline">
                        {fullName(d.patient)}
                      </Link>
                      <p className="text-xs text-slate-500">{t('stats.openBills', { count: d.invoices })}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-red-700">{money(d.balance)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {treatment && (
          <Card>
            <CardHeader title={t('stats.byCondition')} description={t('stats.byConditionHelp')} />
            {treatment.byInjury.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">{t('stats.noActivePlans')}</p>
            ) : (
              <ul className="space-y-3 px-5 py-4 sm:px-6">
                {/* Plans not linked to a condition page come last, whatever their number. */}
                {[...treatment.byInjury].sort((a, b) => Number(a.injuryKey === null) - Number(b.injuryKey === null)).map((b) => {
                  const name = b.title ? (b.title[lang as 'fr' | 'ar' | 'en'] ?? b.title.fr) : b.injuryKey ?? t('stats.otherCondition');
                  return (
                    <li key={b.injuryKey ?? '_'}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate text-slate-700">{name}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-900">{b.plans}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <div className="h-full rounded-full bg-brand-600" style={{ width: `${(b.plans / maxInjury) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>

      {!hasCharts && can('content.write') && <p className="text-sm text-slate-500">{t('stats.limitedAccess')}</p>}
    </div>
  );
}
