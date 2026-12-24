import type { User } from '@shared/types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ApiError, api, changePassword } from '@/lib/api';
import { errorMessage, fieldMessage } from '@/lib/errors';
import * as check from '@/lib/validate';
import { useAuth } from '@/session/AuthContext';
import { Button, Field } from '@/ui/controls';
import { Alert } from '@/ui/layout';

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const found = check.problems({
      currentPassword: check.required(current),
      newPassword: check.password(next) ?? (next === current ? 'PASSWORD_UNCHANGED' : undefined),
      confirm: again === next ? undefined : 'PASSWORDS_DONT_MATCH',
    });
    setErrors(found);
    setError(undefined);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await changePassword(current, next);
      setUser((await api.get<{ user: User }>('/auth/me')).user);
      setCurrent('');
      setNext('');
      setAgain('');
      onDone?.();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label={t('auth.currentPassword')} secret latin autoComplete="current-password" value={current} onChangeText={setCurrent} error={fieldMessage(t, errors.currentPassword)} />
      <Field label={t('auth.newPassword')} hint={t('auth.passwordRules')} secret latin autoComplete="new-password" value={next} onChangeText={setNext} error={fieldMessage(t, errors.newPassword)} />
      <Field label={t('auth.confirmPassword')} secret latin autoComplete="new-password" value={again} onChangeText={setAgain} error={fieldMessage(t, errors.confirm)} />
      <Button title={t('auth.changePasswordTitle')} loading={busy} onPress={() => void submit()} />
    </View>
  );
}
