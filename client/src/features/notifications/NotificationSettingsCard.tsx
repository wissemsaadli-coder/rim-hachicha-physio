import { Volume2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Field';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../lib/errors';
import { playChime } from '../../lib/sound';
import type { NotificationSettings, NotificationType, User } from '../../lib/types';
import { useRealtime } from '../realtime/context';
import { useSettings } from '../schedule/api';
import { notificationTypesFor } from './describe';

const DEFAULTS: NotificationSettings = { sound: true, desktop: false, mutedTypes: [] };

function desktopSupport(): 'unsupported' | NotificationPermission {
  return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
}

/** Lets each person choose how they hear about new notifications. */
export function NotificationSettingsCard() {
  const { t } = useTranslation();
  const { user, setUser, can } = useAuth();
  const { connected } = useRealtime();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [permission, setPermission] = useState(desktopSupport);
  const { data: clinic } = useSettings();
  if (!user) return null;

  const settings = { ...DEFAULTS, ...user.notificationSettings };
  const types = notificationTypesFor(user.role, can('appointments.write'));
  // Only channels the clinic has switched on, and only where this person can be reached.
  const offerEmail = Boolean(clinic?.messaging?.email && user.email);
  const offerWhatsapp = Boolean(clinic?.messaging?.whatsapp && user.role === 'client' && user.phone);

  const save = async (patch: Partial<NotificationSettings>) => {
    setError(null);
    setSaving(true);
    try {
      const res = await api.patch<{ user: User }>('/auth/me', { notificationSettings: patch });
      setUser(res.user);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setSaving(false);
    }
  };

  const toggleDesktop = async (on: boolean) => {
    if (on && permission === 'default') {
      const answer = await Notification.requestPermission();
      setPermission(answer);
      if (answer !== 'granted') return;
    }
    await save({ desktop: on });
  };

  const toggleType = (type: NotificationType, receive: boolean) =>
    save({ mutedTypes: receive ? settings.mutedTypes.filter((m) => m !== type) : [...settings.mutedTypes, type] });

  return (
    <Card>
      <CardHeader title={t('notifications.settings.title')} description={t('notifications.settings.intro')} />
      <div className="space-y-5 p-5 sm:px-6">
        <p className="flex items-center gap-2 text-sm text-slate-600" role="status">
          <span className={cn('size-2 rounded-full', connected ? 'bg-emerald-500' : 'bg-amber-500')} aria-hidden />
          {connected ? t('notifications.settings.live') : t('notifications.settings.reconnecting')}
        </p>
        {error && <Alert variant="error">{error}</Alert>}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <Checkbox
            label={t('notifications.settings.sound')}
            description={t('notifications.settings.soundHelp')}
            checked={settings.sound}
            disabled={saving}
            onChange={(e) => void save({ sound: e.target.checked })}
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => playChime()}>
            <Volume2 className="size-4" aria-hidden />
            {t('notifications.settings.testSound')}
          </Button>
        </div>

        <div className="space-y-2">
          <Checkbox
            label={t('notifications.settings.desktop')}
            description={permission === 'unsupported' ? t('notifications.settings.desktopUnsupported') : t('notifications.settings.desktopHelp')}
            checked={settings.desktop && permission === 'granted'}
            disabled={saving || permission === 'unsupported' || permission === 'denied'}
            onChange={(e) => void toggleDesktop(e.target.checked)}
          />
          {permission === 'denied' && <Alert variant="info">{t('notifications.settings.desktopBlocked')}</Alert>}
        </div>

        {(offerEmail || offerWhatsapp) && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-900">{t('notifications.settings.outside')}</legend>
            <div className="space-y-2">
              {offerEmail && (
                <Checkbox
                  label={t('notifications.settings.email')}
                  description={t(user.role === 'client' ? 'notifications.settings.emailHelpClient' : 'notifications.settings.emailHelpTeam', { email: `\u2066${user.email}\u2069` })}
                  checked={settings.email !== false}
                  disabled={saving}
                  onChange={(e) => void save({ email: e.target.checked })}
                />
              )}
              {offerWhatsapp && (
                <Checkbox
                  label={t('notifications.settings.whatsapp')}
                  description={t('notifications.settings.whatsappHelp', { phone: `\u2066${user.phone}\u2069` })}
                  checked={settings.whatsapp !== false}
                  disabled={saving}
                  onChange={(e) => void save({ whatsapp: e.target.checked })}
                />
              )}
            </div>
          </fieldset>
        )}

        {types.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-900">{t('notifications.settings.receive')}</legend>
            <div className="space-y-2">
              {types.map((type) => (
                <Checkbox
                  key={type}
                  label={t(`notifications.settings.types.${type}`)}
                  checked={!settings.mutedTypes.includes(type)}
                  disabled={saving}
                  onChange={(e) => void toggleType(type, e.target.checked)}
                />
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </Card>
  );
}
