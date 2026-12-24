import { useTranslation } from 'react-i18next';
import { AuthShell } from '@/features/AuthShell';
import { PasswordForm } from '@/features/PasswordForm';
import { useAuth } from '@/session/AuthContext';
import { Button } from '@/ui/controls';

/** After signing in with a temporary password given by the clinic. */
export default function ChangePassword() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  return (
    <AuthShell title={t('auth.changePasswordTitle')} subtitle={t('auth.mustChangePassword')}>
      <PasswordForm />
      <Button variant="plain" small title={t('nav.logout')} onPress={() => void logout()} />
    </AuthShell>
  );
}
