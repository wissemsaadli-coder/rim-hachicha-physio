import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { currentLanguage } from '@/i18n';
import { ApiError } from '@/lib/api';
import { errorMessage, fieldMessage } from '@/lib/errors';
import * as check from '@/lib/validate';
import { useAuth } from '@/session/AuthContext';
import { useClinic } from '@/session/ClinicContext';
import { Button, Field } from '@/ui/controls';
import { Alert, Screen } from '@/ui/layout';
import { Txt } from '@/ui/Txt';

const EMPTY = { firstName: '', lastName: '', phone: '', email: '', password: '' };
type Key = keyof typeof EMPTY;

/** A visitor opens a patient account; the clinic still confirms every booking. */
export default function Register() {
  const { t } = useTranslation();
  const { register } = useAuth();
  const { clinic } = useClinic();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const bind = (key: Key) => ({
    value: form[key],
    onChangeText: (v: string) => setForm((f) => ({ ...f, [key]: v })),
    error: fieldMessage(t, errors[key]),
  });

  const submit = async () => {
    const found = check.problems({
      firstName: check.required(form.firstName),
      lastName: check.required(form.lastName),
      phone: check.required(form.phone) ?? check.phone(form.phone),
      email: form.email.trim() ? check.email(form.email) : undefined,
      password: check.password(form.password),
    });
    setErrors(found);
    setError(undefined);
    if (Object.keys(found).length) return setError(t('errors.VALIDATION_ERROR'));
    setBusy(true);
    try {
      await register({ ...form, email: form.email.trim() || undefined, preferredLanguage: currentLanguage() });
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      const code = err instanceof ApiError ? err.code : '';
      setError(code === 'DUPLICATE_VALUE' ? t('auth.alreadyRegistered') : code === 'SERVER_OUTDATED' ? t('app.outdated') : errorMessage(t, err));
      setBusy(false);
    }
  };

  return (
    <Screen refresh={false}>
      <Txt>{t('auth.registerSubtitle')}</Txt>
      {clinic?.info.demo ? <Alert tone="info">{t('auth.demoPrivacy')}</Alert> : null}
      <Field label={t('users.firstName')} autoComplete="given-name" {...bind('firstName')} />
      <Field label={t('users.lastName')} autoComplete="family-name" {...bind('lastName')} />
      <Field label={t('users.phone')} hint={t('auth.phoneHint')} latin inputMode="tel" autoComplete="tel" placeholder="+216 20 123 456" {...bind('phone')} />
      <Field label={t('users.email')} optional latin inputMode="email" autoComplete="email" {...bind('email')} />
      <Field label={t('auth.password')} hint={t('auth.passwordRules')} secret latin autoComplete="new-password" textContentType="newPassword" {...bind('password')} />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Button title={t('auth.createAccount')} loading={busy} onPress={() => void submit()} />
    </Screen>
  );
}
