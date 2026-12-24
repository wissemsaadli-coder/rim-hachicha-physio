import { useRouter } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { PatientSearch } from '@/features/PatientSearch';
import { useAuth } from '@/session/AuthContext';
import { Button } from '@/ui/controls';
import { Screen } from '@/ui/layout';

export default function Patients() {
  const { t } = useTranslation();
  const router = useRouter();
  const { can } = useAuth();
  return (
    <Screen>
      {can('patients.write') ? <Button variant="secondary" icon={UserPlus} title={t('users.newClient')} onPress={() => router.push('/team/patient/new')} /> : null}
      <PatientSearch onPick={(p) => router.push({ pathname: '/team/patient/[id]', params: { id: p.id } })} />
    </Screen>
  );
}
