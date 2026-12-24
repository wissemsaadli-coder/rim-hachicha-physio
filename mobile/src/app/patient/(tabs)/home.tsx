import { fmtDateTime } from '@shared/datetime';
import { formatMoney } from '@shared/money';
import { useRouter } from 'expo-router';
import { CalendarPlus, Flag, MapPin, Phone } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, View } from 'react-native';
import { AppointmentBadge } from '@/features/badges';
import { useClock, useMyAppointments, useMyInvoices, useMyTreatment } from '@/features/data';
import { Progress } from '@/features/treatment';
import { useAuth } from '@/session/AuthContext';
import { useBrand, useClinic } from '@/session/ClinicContext';
import { Button, ButtonRow } from '@/ui/controls';
import { Card, Loaded, Screen } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt, capitalize, own } from '@/ui/Txt';

/** What matters to a patient today: the next appointment, the next step, what is owed. */
export default function PatientHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { clinic } = useClinic();
  const { colors } = useBrand();
  const { tz, lang } = useClock();
  const appointments = useMyAppointments('upcoming');
  const treatment = useMyTreatment();
  const bills = useMyInvoices();
  if (!user) return null;
  const { phone, address } = clinic?.info ?? {};

  return (
    <Screen>
      <Txt variant="title">{t('dashboard.welcome', { name: user.firstName })}</Txt>

      <Card style={{ backgroundColor: colors[700], borderColor: colors[700] }}>
        <Txt variant="small" color={colors[100]}>
          {t('dashboard.nextAppointment')}
        </Txt>
        <NextAppointment query={appointments} tz={tz} lang={lang} />
        <Button variant="secondary" icon={CalendarPlus} title={t('booking.title')} onPress={() => router.navigate('/patient/book')} />
      </Card>

      <Card>
        <Txt variant="small">{t('treatment.myTitle')}</Txt>
        <Loaded query={treatment}>
          {({ plans }) => {
            const plan = plans.find((p) => p.status === 'active') ?? plans[0];
            if (!plan) return <Txt>{t('treatment.noPlanYet')}</Txt>;
            return (
              <>
                <Txt variant="heading">{own(plan.title)}</Txt>
                <Progress done={plan.sessionsDone} planned={plan.plannedSessions} />
                {plan.nextStep && plan.status === 'active' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Flag size={17} color={colors[700]} style={{ marginTop: 3 }} />
                    <Txt style={{ flex: 1 }}>
                      <Txt variant="strong">{t('treatment.nextStepLabel')} </Txt>
                      {own(plan.nextStep)}
                    </Txt>
                  </View>
                ) : null}
                <Button variant="plain" small title={t('treatment.seeAll')} onPress={() => router.navigate('/patient/treatment')} />
              </>
            );
          }}
        </Loaded>
      </Card>

      <Card>
        <Txt variant="small">{t('billing.myBalance')}</Txt>
        <Loaded query={bills}>
          {({ balance }) => (
            <>
              <Txt variant="title" color={balance > 0 ? C.red : C.green}>
                {formatMoney(balance, lang)}
              </Txt>
              <Button variant="plain" small title={t('billing.myTitle')} onPress={() => router.navigate('/patient/bills')} />
            </>
          )}
        </Loaded>
      </Card>

      {phone || address ? (
        <Card>
          {address ? <Txt>{own(address)}</Txt> : null}
          <ButtonRow>
            {phone ? <Button grow small variant="secondary" icon={Phone} title={t('app.callClinic')} onPress={() => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`)} /> : null}
            {address ? <Button grow small variant="secondary" icon={MapPin} title={t('app.directions')} onPress={() => void Linking.openURL(mapUrl(address))} /> : null}
          </ButtonRow>
        </Card>
      ) : null}
    </Screen>
  );
}

function NextAppointment({ query, tz, lang }: { query: ReturnType<typeof useMyAppointments>; tz: string; lang: string }) {
  const { t } = useTranslation();
  return (
    <Loaded query={query}>
      {(items) => {
        const next = items[0];
        if (!next) return <Txt color="#fff">{t('appointments.noneUpcoming')}</Txt>;
        return (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt variant="heading" color="#fff" style={{ flex: 1 }}>
              {capitalize(fmtDateTime(next.start, tz, lang))}
            </Txt>
            <AppointmentBadge status={next.status} />
          </View>
        );
      }}
    </Loaded>
  );
}

const mapUrl = (address: string) =>
  Platform.OS === 'ios' ? `https://maps.apple.com/?q=${encodeURIComponent(address)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
