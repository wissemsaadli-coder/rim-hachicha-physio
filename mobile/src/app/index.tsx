import { Redirect } from 'expo-router';
import { WifiOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/session/AuthContext';
import { useClinic } from '@/session/ClinicContext';
import { AuthShell } from '@/features/AuthShell';
import { Button } from '@/ui/controls';
import { Empty } from '@/ui/layout';

/** Decides where to start: everything else is reached from here. */
export default function Index() {
  const { t } = useTranslation();
  const { clinic } = useClinic();
  const { user, isUnreachable, retry } = useAuth();
  if (!clinic) return <Redirect href="/connect" />;
  if (isUnreachable) {
    return (
      <AuthShell title={t('app.offline.title')}>
        <Empty icon={WifiOff} text={t('app.offline.text')}>
          <Button title={t('common.retry')} onPress={retry} />
        </Empty>
      </AuthShell>
    );
  }
  if (!user) return <Redirect href="/login" />;
  if (user.mustChangePassword) return <Redirect href="/change-password" />;
  return <Redirect href={user.role === 'client' ? '/patient/home' : '/team/home'} />;
}
