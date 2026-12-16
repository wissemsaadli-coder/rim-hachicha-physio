import { Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox, TextField } from '../../components/ui/Field';
import { ApiError } from '../../lib/api';
import { errorMessage, fieldMessage } from '../../lib/errors';
import { useSaveMessaging, type MessagingSettings } from './api';
import { ChannelStatus } from './ChannelStatus';
import { SecretField } from './SecretField';
import { TestSend } from './TestSend';

const APP_PASSWORDS_URL = 'https://myaccount.google.com/apppasswords';

/** Gmail account the clinic sends from, with a Google app password. */
export function EmailCard({ settings }: { settings: MessagingSettings['email'] }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const save = useSaveMessaging();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [gmailAddress, setGmailAddress] = useState(settings.gmailAddress);
  const [senderName, setSenderName] = useState(settings.senderName);
  const [appPassword, setAppPassword] = useState<string | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);

  const fields = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const dirty =
    enabled !== settings.enabled || gmailAddress !== settings.gmailAddress || senderName !== settings.senderName || appPassword !== undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    save.mutate(
      { email: { enabled, gmailAddress: gmailAddress.trim(), senderName: senderName.trim(), ...(appPassword !== undefined && { appPassword }) } },
      {
        onSuccess: () => {
          setAppPassword(undefined);
          setSaved(true);
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Mail className="size-5 text-brand-700" aria-hidden />
            {t('messaging.email.title')}
          </span>
        }
        description={t('messaging.email.intro')}
        actions={<ChannelStatus on={settings.enabled} />}
      />
      <form onSubmit={submit} className="space-y-5 p-5 sm:px-6" noValidate>
        <details className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-inset ring-sky-200">
          <summary className="cursor-pointer font-medium">{t('messaging.email.howTo')}</summary>
          <ol className="mt-2 list-decimal space-y-1 ps-5">
            <li>{t('messaging.email.step1')}</li>
            <li>
              <Trans
                i18nKey="messaging.email.step2"
                components={{ a: <a href={APP_PASSWORDS_URL} target="_blank" rel="noreferrer noopener" className="font-medium underline" /> }}
              />
            </li>
            <li>{t('messaging.email.step3')}</li>
            <li>{t('messaging.email.step4')}</li>
          </ol>
          <p className="mt-2 text-xs">{t('messaging.email.limits')}</p>
        </details>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('messaging.email.address')}
            type="email"
            inputMode="email"
            autoComplete="off"
            dir="ltr"
            placeholder="cabinet.exemple@gmail.com"
            value={gmailAddress}
            onChange={(e) => setGmailAddress(e.target.value)}
            error={fieldMessage(t, fields['email.gmailAddress'])}
          />
          <TextField
            label={t('messaging.email.senderName')}
            hint={t('messaging.email.senderNameHint')}
            optional
            value={senderName}
            maxLength={100}
            onChange={(e) => setSenderName(e.target.value)}
          />
        </div>
        <SecretField
          label={t('messaging.email.appPassword')}
          hint={t('messaging.email.appPasswordHint')}
          isSet={settings.appPasswordSet}
          value={appPassword}
          onChange={setAppPassword}
          autoComplete="new-password"
        />
        <Checkbox
          label={t('messaging.email.enable')}
          description={t('messaging.email.enableHelp')}
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />

        <div aria-live="polite" className="empty:hidden">
          {save.isError && <Alert variant="error">{errorMessage(t, save.error)}</Alert>}
          {saved && !dirty && <Alert variant="success">{t('messaging.saved')}</Alert>}
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending} disabled={!dirty}>
            {t('common.save')}
          </Button>
        </div>
      </form>
      <div className="border-t border-slate-100 p-5 sm:px-6">
        <TestSend
          channel="email"
          defaultTo={user?.email ?? ''}
          blockedReason={!settings.gmailAddress || !settings.appPasswordSet ? t('messaging.test.needsSaved') : dirty ? t('messaging.test.unsaved') : undefined}
        />
      </div>
    </Card>
  );
}
