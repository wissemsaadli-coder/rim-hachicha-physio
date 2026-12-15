import { ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { useSettings } from '../../features/schedule/api';
import { useMyTreatment } from '../../features/treatment/api';
import { PlanStatusBadge, PlanView } from '../../features/treatment/PlanView';
import { SessionList } from '../../features/treatment/SessionList';
import { errorMessage } from '../../lib/errors';

/** The patient's own follow-up: the whole process, where they are, and every session. */
export function MyTreatmentPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error } = useMyTreatment();
  const { data: settings } = useSettings();
  const tz = settings?.timezone ?? 'Africa/Tunis';

  if (isLoading) return <PageLoader />;
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  return (
    <>
      <PageHeader title={t('treatment.myTitle')} description={t('treatment.myIntro')} />
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          {data.plans.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 p-10 text-center">
              <ClipboardList className="size-10 text-slate-300" aria-hidden />
              <p className="text-sm text-slate-500">{t('treatment.noPlanYet')}</p>
            </Card>
          ) : (
            data.plans.map((plan) => (
              <Card key={plan.id}>
                <CardHeader title={plan.title} actions={<PlanStatusBadge status={plan.status} />} />
                <div className="p-5 sm:p-6">
                  <PlanView plan={plan} />
                </div>
              </Card>
            ))
          )}
        </div>
        <Card className="xl:col-span-2">
          <CardHeader title={t('treatment.sessionsTitle')} description={t('treatment.sessionsDone', { count: data.sessions.length })} />
          <SessionList sessions={data.sessions} plans={data.plans} timezone={tz} />
        </Card>
      </div>
    </>
  );
}
