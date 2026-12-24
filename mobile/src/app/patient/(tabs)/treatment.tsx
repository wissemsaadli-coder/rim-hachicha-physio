import { ClipboardList } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useMyTreatment } from '@/features/data';
import { PlanCard, SessionCards } from '@/features/treatment';
import { Empty, Loaded, Screen, SectionTitle } from '@/ui/layout';

/** The patient's own follow-up: the whole course, where they are, and every session. */
export default function MyTreatment() {
  const { t } = useTranslation();
  const query = useMyTreatment();
  return (
    <Screen>
      <Loaded query={query}>
        {({ plans, sessions }) => (
          <>
            {plans.length === 0 ? <Empty icon={ClipboardList} text={t('treatment.noPlanYet')} /> : plans.map((p) => <PlanCard key={p.id} plan={p} />)}
            {sessions.length > 0 ? (
              <>
                <SectionTitle>{t('treatment.sessionsTitle')}</SectionTitle>
                <SessionCards sessions={sessions} />
              </>
            ) : null}
          </>
        )}
      </Loaded>
    </Screen>
  );
}
