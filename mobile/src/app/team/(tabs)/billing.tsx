import { formatMoney } from '@shared/money';
import type { InvoiceStatus } from '@shared/types';
import { useRouter } from 'expo-router';
import { Receipt } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BillRows } from '@/features/bills';
import { useClock, useInvoices } from '@/features/data';
import { Button, Choice } from '@/ui/controls';
import { Card, Empty, Loaded, Screen } from '@/ui/layout';
import { Txt } from '@/ui/Txt';

const FILTERS = ['all', 'unpaid', 'partially_paid', 'paid'] as const;

export default function Billing() {
  const { t } = useTranslation();
  const router = useRouter();
  const { lang } = useClock();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const query = useInvoices(filter === 'all' ? {} : { status: filter satisfies InvoiceStatus });
  return (
    <Screen>
      <Choice options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? t('common.all') : t(`billing.status.${f}`) }))} value={filter} onChange={setFilter} />
      <Loaded query={query}>
        {({ pages }) => {
          const items = pages.flatMap((p) => p.items);
          if (!items.length) return <Empty icon={Receipt} text={t('billing.empty')} />;
          return (
            <>
              <Card>
                <Txt variant="small">{t('billing.totalBalance')}</Txt>
                <Txt variant="title">{formatMoney(pages[0]!.totals.balance, lang)}</Txt>
              </Card>
              <BillRows showPatient items={items} onOpen={(id) => router.push({ pathname: '/team/bill/[id]', params: { id } })} />
              {query.hasNextPage ? <Button small variant="secondary" title={t('app.loadMore')} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
