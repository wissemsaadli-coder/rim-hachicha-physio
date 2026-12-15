import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { ChangePasswordForm } from '../../components/ChangePasswordForm';
import { Alert } from '../../components/ui/Alert';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { SelectField } from '../../components/ui/Field';
import { NotificationSettingsCard } from '../../features/notifications/NotificationSettingsCard';
import { api } from '../../lib/api';
import { fullName } from '../../lib/format';
import type { Language, User } from '../../lib/types';

export function AccountPage() {
  const { t, i18n } = useTranslation();
  const { user, setUser } = useAuth();
  const [done, setDone] = useState(false);
  if (!user) return null;

  const changeLanguage = async (lang: Language) => {
    await i18n.changeLanguage(lang);
    const res = await api.patch<{ user: User }>('/auth/me', { preferredLanguage: lang });
    setUser(res.user);
  };

  return (
    <>
      <PageHeader title={t('account.title')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('account.profile')} />
          <dl className="space-y-3 p-5 text-sm sm:px-6">
            <div>
              <dt className="text-slate-500">{fullName(user)}</dt>
              <dd className="font-medium text-slate-900">{t(`roles.${user.role}`)}</dd>
            </div>
            {user.email && (
              <div>
                <dt className="text-slate-500">{t('users.email')}</dt>
                <dd className="font-medium text-slate-900" dir="ltr">
                  {user.email}
                </dd>
              </div>
            )}
            {user.phone && (
              <div>
                <dt className="text-slate-500">{t('users.phone')}</dt>
                <dd className="font-medium text-slate-900" dir="ltr">
                  {user.phone}
                </dd>
              </div>
            )}
          </dl>
          <div className="border-t border-slate-100 p-5 sm:px-6">
            <SelectField
              label={t('users.language')}
              hint={t('account.languageHelp')}
              value={user.preferredLanguage}
              onChange={(e) => void changeLanguage(e.target.value as Language)}
            >
              <option value="fr">Français</option>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </SelectField>
          </div>
        </Card>
        <Card>
          <CardHeader title={t('auth.changePasswordTitle')} />
          <div className="p-5 sm:px-6">
            {done && (
              <Alert variant="success" className="mb-4">
                {t('auth.passwordChanged')}
              </Alert>
            )}
            <ChangePasswordForm onSuccess={() => setDone(true)} />
          </div>
        </Card>
        <NotificationSettingsCard />
      </div>
    </>
  );
}
