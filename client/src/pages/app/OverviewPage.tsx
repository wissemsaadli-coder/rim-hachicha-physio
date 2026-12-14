import { CalendarDays, UserCog, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Card, PageHeader } from '../../components/ui/Card';
import { useUsers } from '../../features/users/api';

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

function StaffOverview() {
  const { t } = useTranslation();
  const { can, user } = useAuth();
  const clients = useUsers({ role: 'client', limit: 1 });
  const isAdmin = user?.role === 'admin';
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {can('patients.read') && <StatCard label={t('dashboard.clientsCard')} value={clients.data?.total} to="/app/clients" icon={Users} />}
      {isAdmin && <TeamStat />}
    </div>
  );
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
      {!isClient && <StaffOverview />}
      <Card className="mt-6 flex items-start gap-4 p-5">
        <CalendarDays className="size-6 shrink-0 text-brand-700" aria-hidden />
        <p className="text-sm text-slate-600">{t('dashboard.upcomingFeatures')}</p>
      </Card>
    </>
  );
}
