import { fullName } from '@shared/format';
import type { Language, NotificationSettings, NotificationType, User } from '@shared/types';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { notificationTypesFor } from '@/features/notifications';
import { PasswordForm } from '@/features/PasswordForm';
import { LANGUAGES, changeLanguage, currentLanguage } from '@/i18n';
import { api, clinicBase } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/session/AuthContext';
import { useBrand, useClinic } from '@/session/ClinicContext';
import { Button, Choice, Toggle } from '@/ui/controls';
import { Alert, Card, Screen, SectionTitle } from '@/ui/layout';
import { Txt, ltr } from '@/ui/Txt';

export default function Account() {
  const { t } = useTranslation();
  const { user, setUser, logout, can } = useAuth();
  const { canChange, leave } = useClinic();
  const { name } = useBrand();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [changed, setChanged] = useState(false);
  const { data: messaging } = useQuery({
    queryKey: ['settings', 'messaging'],
    queryFn: () => api.get<{ messaging?: { email: boolean; whatsapp: boolean } }>('/settings').then((r) => r.messaging ?? null),
  });
  if (!user) return null;

  const prefs = user.notificationSettings;
  const muted = prefs?.mutedTypes ?? [];
  const types = notificationTypesFor(user.role, can('appointments.write'));

  const save = async (patch: { preferredLanguage?: Language; notificationSettings?: Partial<NotificationSettings> }) => {
    setError(undefined);
    setSaving(true);
    try {
      setUser((await api.patch<{ user: User }>('/auth/me', patch)).user);
      return true;
    } catch (err) {
      setError(errorMessage(t, err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const setLanguage = async (lang: Language) => {
    // Saved first: going to or from Arabic restarts the app.
    if (await save({ preferredLanguage: lang })) await changeLanguage(lang);
  };

  const mute = (type: NotificationType, receive: boolean) =>
    save({ notificationSettings: { mutedTypes: receive ? muted.filter((m) => m !== type) : [...muted, type] } });

  return (
    <Screen>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Card>
        <Txt variant="heading">{fullName(user)}</Txt>
        <Txt variant="small">
          {t(`roles.${user.role}`)} · {name}
        </Txt>
        {user.phone ? <Txt>{ltr(user.phone)}</Txt> : null}
        {user.email ? <Txt>{ltr(user.email)}</Txt> : null}
      </Card>

      <SectionTitle>{t('nav.language')}</SectionTitle>
      <Card>
        <Choice options={LANGUAGES.map((l) => ({ value: l, label: t(`app.language.${l}`) }))} value={currentLanguage()} onChange={(l) => void setLanguage(l)} />
        <Txt variant="small">{t('app.restartNote')}</Txt>
      </Card>

      {types.length > 0 ? (
        <>
          <SectionTitle>{t('notifications.settings.receive')}</SectionTitle>
          <Card>
            {types.map((type) => (
              <Toggle key={type} label={t(`notifications.settings.types.${type}`)} value={!muted.includes(type)} disabled={saving} onChange={(on) => void mute(type, on)} />
            ))}
            {messaging?.email && user.email ? (
              <Toggle
                label={t('notifications.settings.email')}
                help={t(user.role === 'client' ? 'notifications.settings.emailHelpClient' : 'notifications.settings.emailHelpTeam', { email: ltr(user.email) })}
                value={prefs?.email !== false}
                disabled={saving}
                onChange={(on) => void save({ notificationSettings: { email: on } })}
              />
            ) : null}
            {messaging?.whatsapp && user.role === 'client' && user.phone ? (
              <Toggle
                label={t('notifications.settings.whatsapp')}
                help={t('notifications.settings.whatsappHelp', { phone: ltr(user.phone) })}
                value={prefs?.whatsapp !== false}
                disabled={saving}
                onChange={(on) => void save({ notificationSettings: { whatsapp: on } })}
              />
            ) : null}
          </Card>
        </>
      ) : null}

      <SectionTitle>{t('auth.changePasswordTitle')}</SectionTitle>
      <Card>
        {changed ? <Alert tone="success">{t('auth.passwordChanged')}</Alert> : null}
        <PasswordForm onDone={() => setChanged(true)} />
      </Card>

      {user.role !== 'client' ? (
        <Card>
          <Txt>{t('app.openSiteHelp')}</Txt>
          <Button variant="secondary" icon={ExternalLink} title={t('app.openSite')} onPress={() => void Linking.openURL(clinicBase())} />
        </Card>
      ) : null}

      <Button
        variant="secondary"
        icon={LogOut}
        title={t('nav.logout')}
        onPress={() => void confirm(t('nav.logout'), t('app.logoutConfirm'), t('nav.logout'), t('common.cancel')).then((yes) => (yes ? logout() : undefined))}
      />
      {canChange ? (
        <Button
          variant="plain"
          small
          title={t('app.connect.change')}
          onPress={() => void confirm(t('app.connect.change'), t('app.changeClinicConfirm'), t('app.connect.change'), t('common.cancel')).then((yes) => (yes ? leave() : undefined))}
        />
      ) : null}
    </Screen>
  );
}
