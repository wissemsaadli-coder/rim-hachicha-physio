import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ME_QUERY_KEY, useAuth } from '../../auth/AuthContext';
import { ChangePasswordForm } from '../../components/ChangePasswordForm';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { AuthShell } from './AuthShell';

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return (
    <AuthShell title={t('auth.changePasswordTitle')}>
      {user?.mustChangePassword && (
        <Alert variant="info" className="mb-5">
          {t('auth.mustChangePassword')}
        </Alert>
      )}
      <ChangePasswordForm
        onSuccess={async () => {
          await queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
          navigate('/app', { replace: true });
        }}
      />
      <Button
        variant="ghost"
        size="sm"
        className="mt-4"
        onClick={async () => {
          await logout();
          navigate('/login', { replace: true });
        }}
      >
        {t('nav.logout')}
      </Button>
    </AuthShell>
  );
}
