import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox, PasswordField, TextField } from '../../components/ui/Field';
import { errorMessage } from '../../lib/errors';
import { useClinicInfo } from '../../features/content/api';
import { DemoAccounts } from './DemoAccounts';
import { AuthShell } from './AuthShell';

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const { data: clinic } = useClinicInfo();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const signIn = async (id: string, pass: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ identifier: id.trim(), password: pass, rememberMe });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(user.mustChangePassword ? '/change-password' : from?.startsWith('/app') ? from : '/app', { replace: true });
    } catch (err) {
      setError(errorMessage(t, err));
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(identifier, password);
  };

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
      {clinic?.demo && <DemoAccounts onPick={(id, pass) => void signIn(id, pass)} disabled={submitting} />}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && <Alert variant="error">{error}</Alert>}
        <TextField
          label={t('auth.identifier')}
          name="identifier"
          autoComplete="username"
          inputMode="email"
          required
          autoFocus
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          dir="ltr"
        />
        <PasswordField
          label={t('auth.password')}
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Checkbox label={t('auth.rememberMe')} checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
        <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={!identifier || !password}>
          {submitting ? t('auth.submitting') : t('auth.submit')}
        </Button>
        {clinic?.allowSignup && (
          <p className="text-center text-sm text-slate-600">
            {t('auth.noAccountYet')}{' '}
            <Link to="/register" state={location.state} className="font-medium text-brand-700 hover:underline">
              {t('auth.createAccount')}
            </Link>
          </p>
        )}
        <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <p>{t('auth.forgotPassword')}</p>
          {!clinic?.allowSignup && <p>{t('auth.noAccount')}</p>}
        </div>
      </form>
    </AuthShell>
  );
}
