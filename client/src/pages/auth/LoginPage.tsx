import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Checkbox, PasswordField, TextField } from '../../components/ui/Field';
import { errorMessage } from '../../lib/errors';
import { AuthShell } from './AuthShell';

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ identifier: identifier.trim(), password, rememberMe });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(user.mustChangePassword ? '/change-password' : from?.startsWith('/app') ? from : '/app', { replace: true });
    } catch (err) {
      setError(errorMessage(t, err));
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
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
        <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <p>{t('auth.forgotPassword')}</p>
          <p>{t('auth.noAccount')}</p>
        </div>
      </form>
    </AuthShell>
  );
}
