import { formatMoney } from '@shared/money';
import { useRouter } from 'expo-router';
import { Receipt } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { BillRows } from '@/features/bills';
import { useClock, useMyInvoices } from '@/features/data';
import { Card, Empty, Loaded, Screen } from '@/ui/layout';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

export default function MyBills() {
  const { t } = useTranslation();
  const router = useRouter();
  const { lang } = useClock();
  const query = useMyInvoices();
  return (
    <Screen>
      <Loaded query={query}>
        {({ items, balance }) =>
          items.length === 0 ? (
            <Empty icon={Receipt} text={t('billing.myEmpty')} />
          ) : (
            <>
              <Card>
                <Txt variant="small">{t('billing.myBalance')}</Txt>
                <Txt variant="title" color={balance > 0 ? C.red : C.green}>
                  {formatMoney(balance, lang)}
                </Txt>
                <Txt variant="small">{t('billing.payAtClinic')}</Txt>
              </Card>
              <BillRows items={items} onOpen={(id) => router.push({ pathname: '/patient/bill/[id]', params: { id } })} />
            </>
          )
        }
      </Loaded>
    </Screen>
  );
}
