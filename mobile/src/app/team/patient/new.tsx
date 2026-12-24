import { fullName } from '@shared/format';
import type { Language, User } from '@shared/types';
import { useRouter } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';
import { useCreatePatient } from '@/features/data';
import { LANGUAGES } from '@/i18n';
import { ApiError, clinicBase } from '@/lib/api';
import { errorMessage, fieldMessage } from '@/lib/errors';
import * as check from '@/lib/validate';
import { useBrand } from '@/session/ClinicContext';
import { Button, Choice, Field } from '@/ui/controls';
import { Alert, Card, Screen } from '@/ui/layout';
import { Txt, ltr } from '@/ui/Txt';

const EMPTY = { firstName: '', lastName: '', phone: '', email: '' };
type Key = keyof typeof EMPTY;

export default function NewPatient() {
  const { t } = useTranslation();
  const create = useCreatePatient();
  const [form, setForm] = useState(EMPTY);
  const [language, setLanguage] = useState<Language>('fr');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [created, setCreated] = useState<{ user: User; password: string } | null>(null);
  const bind = (key: Key) => ({
    value: form[key],
    onChangeText: (v: string) => setForm((f) => ({ ...f, [key]: v })),
    error: fieldMessage(t, errors[key]),
  });

  const submit = async () => {
    const phone = form.phone.trim();
    const email = form.email.trim();
    const found = check.problems({
      firstName: check.required(form.firstName),
      lastName: check.required(form.lastName),
      phone: phone ? check.phone(phone) : undefined,
      email: email ? check.email(email) : phone ? undefined : 'EMAIL_OR_PHONE_REQUIRED',
    });
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      const { user, temporaryPassword } = await create.mutateAsync({ firstName: form.firstName, lastName: form.lastName, phone: phone || undefined, email: email || undefined, preferredLanguage: language });
      setCreated({ user, password: temporaryPassword ?? '' });
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
    }
  };

  if (created) return <Access {...created} />;
  return (
    <Screen refresh={false}>
      {create.isError ? <Alert tone="error">{errorMessage(t, create.error)}</Alert> : null}
      <Field label={t('users.firstName')} {...bind('firstName')} />
      <Field label={t('users.lastName')} {...bind('lastName')} />
      <Field label={t('users.phone')} latin inputMode="tel" placeholder="+216 20 123 456" {...bind('phone')} />
      <Field label={t('users.email')} latin inputMode="email" hint={t('users.identifierHelp')} {...bind('email')} />
      <Choice label={t('users.language')} options={LANGUAGES.map((l) => ({ value: l, label: t(`app.language.${l}`) }))} value={language} onChange={setLanguage} />
      <Button title={t('common.create')} loading={create.isPending} onPress={() => void submit()} />
    </Screen>
  );
}

/** Shown once: the temporary password, to hand to the patient. */
function Access({ user, password }: { user: User; password: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { name } = useBrand();
  const identifier = user.phone ?? user.email ?? '';
  return (
    <Screen refresh={false}>
      <Alert tone="success">{t('users.created')}</Alert>
      <Card>
        <Txt variant="heading">{t('users.tempPasswordTitle')}</Txt>
        <Txt variant="title" selectable center>
          {ltr(password)}
        </Txt>
        <Txt>{t('users.loginWith', { identifier: ltr(identifier) })}</Txt>
        <Txt variant="small">{t('users.tempPasswordHelp', { name: fullName(user) })}</Txt>
        <Button icon={Share2} variant="secondary" title={t('app.share')} onPress={() => void Share.share({ message: t('app.shareAccess', { clinic: name, url: clinicBase(), identifier, password }) }).catch(() => undefined)} />
      </Card>
      <Button title={t('agenda.openFile')} onPress={() => router.replace({ pathname: '/team/patient/[id]', params: { id: user.id } })} />
    </Screen>
  );
}
