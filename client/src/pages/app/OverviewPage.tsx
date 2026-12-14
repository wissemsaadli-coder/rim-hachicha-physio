import { CalendarDays, Inbox, UserCog, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Card, PageHeader } from '../../components/ui/Card';
import { useUsers } from '../../features/users/api';
import { useMyAppointments, usePendingRequests } from '../../features/appointments/api';
import { StatusBadge } from '../../features/appointments/StatusBadge';
import { useSettings } from '../../features/schedule/api';
import { fmtDateTime } from '../../lib/datetime';

function StatCard({ label, value, to, icon: Icon }: { label: string; value?: number; to: string; icon: typeof Users }) {
  return (
    <Link to={to} className="block rounded-2xl focus-visible:outline-2">
      <Card className="flex items-center gap-4 p-5 transition hover:shadow-md">
        <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Icon className="size-6" aria-hidden />
        </span>
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900">{value ?? '…'}</p>
        </div>
      </Card>
    </Link>
  );
}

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
    </div>
  );
}

function StaffOverview() {
  const { t } = useTranslation();
  const { can, user } = useAuth();
  const clients = useUsers({ role: 'client', limit: 1 });
  const isAdmin = user?.role === 'admin';
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {can('patients.read') && <StatCard label={t('dashboard.clientsCard')} value={clients.data?.total} to="/app/clients" icon={Users} />}
      {can('appointments.read') && <PendingStat />}
      {isAdmin && <TeamStat />}
    </div>
  );
}

function PendingStat() {
  const { t } = useTranslation();
  const { data } = usePendingRequests();
  return <StatCard label={t('dashboard.pendingCard')} value={data?.length} to="/app/agenda" icon={Inbox} />;
}

function TeamStat() {
  const { t } = useTranslation();
  const team = useUsers({ role: 'staff', limit: 1 });
  return <StatCard label={t('dashboard.teamCard')} value={team.data?.total} to="/app/team" icon={UserCog} />;
}

export function OverviewPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  const isClient = user.role === 'client';
  return (
    <>
      <PageHeader title={t('dashboard.welcome', { name: user.firstName })} description={isClient ? t('dashboard.clientIntro') : t('dashboard.staffIntro')} />
      {isClient ? <ClientOverview /> : <StaffOverview />}
    </>
  );
}
