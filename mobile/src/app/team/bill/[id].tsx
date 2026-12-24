import type { Invoice } from '@shared/types';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BillView, PaymentSheet } from '@/features/bills';
import { useAuth } from '@/session/AuthContext';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/layout';

export default function Bill() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [paying, setPaying] = useState<Invoice | null>(null);
  return (
    <>
      <Screen>
        <BillView
          id={id}
          mine={false}
          action={(invoice) =>
            can('billing.write') && invoice.balance > 0 && invoice.status !== 'cancelled' ? <Button title={t('billing.recordPayment')} onPress={() => setPaying(invoice)} /> : null
          }
        />
      </Screen>
      {paying ? <PaymentSheet invoice={paying} onClose={() => setPaying(null)} /> : null}
    </>
  );
}
