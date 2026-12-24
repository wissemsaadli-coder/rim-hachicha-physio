import { useLocalSearchParams } from 'expo-router';
import { BillView } from '@/features/bills';
import { Screen } from '@/ui/layout';

export default function MyBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <BillView id={id} mine />
    </Screen>
  );
}
