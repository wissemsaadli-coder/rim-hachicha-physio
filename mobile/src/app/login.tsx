import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AuthShell } from '@/features/AuthShell';
import { ApiError, api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/session/AuthContext';
import { useClinic } from '@/session/ClinicContext';
import { Button, Field } from '@/ui/controls';
import { Alert, Card, Row, Rows } from '@/ui/layout';
import { Txt, ltr } from '@/ui/Txt';

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();
  const { login } = useAuth();
  const { clinic, canChange, leave } = useClinic();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (id: string, pass: string) => {
    setError(undefined);
    setBusy(true);
    try {
      await login(id, pass);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'SERVER_OUTDATED' ? t('app.outdated') : errorMessage(t, err));
      setPassword('');
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
      {clinic?.info.demo ? <DemoAccounts disabled={busy} onPick={(id, pass) => void submit(id, pass)} /> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label={t('auth.identifier')} latin inputMode="email" autoComplete="username" textContentType="username" value={identifier} onChangeText={setIdentifier} />
      <Field
        label={t('auth.password')}
        secret
        latin
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={() => identifier && password && void submit(identifier, password)}
      />
      <Button title={t('auth.submit')} loading={busy} disabled={!identifier.trim() || !password} onPress={() => void submit(identifier, password)} />
      {clinic?.info.allowSignup ? <Button variant="secondary" title={t('auth.createAccount')} onPress={() => router.push('/register')} /> : null}
      <View style={{ gap: 6 }}>
        <Txt variant="small">{t('auth.forgotPassword')}</Txt>
        {clinic?.info.allowSignup ? null : <Txt variant="small">{t('auth.noAccount')}</Txt>}
      </View>
      {canChange ? <Button variant="plain" small title={t('app.connect.change')} onPress={() => void leave()} /> : null}
    </AuthShell>
  );
}

interface DemoInfo {
  password: string;
  accounts: { key: string; email: string }[];
}

/** On a demo clinic: the accounts to try, each signing in with one tap. */
function DemoAccounts({ onPick, disabled }: { onPick: (email: string, password: string) => void; disabled: boolean }) {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['content', 'demo'], queryFn: () => api.get<DemoInfo>('/demo'), staleTime: Infinity });
  if (!data?.accounts.length) return null;
  return (
    <Card flush>
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <Txt variant="heading">{t('auth.demoTitle')}</Txt>
        <Txt variant="small">{t('auth.demoText')}</Txt>
      </View>
      <Rows>
        {data.accounts.map((a) => (
          <Row key={a.key} title={t(`auth.demoAccount.${a.key}`)} subtitle={ltr(a.email)} onPress={disabled ? undefined : () => onPick(a.email, data.password)} />
        ))}
      </Rows>
    </Card>
  );
}
