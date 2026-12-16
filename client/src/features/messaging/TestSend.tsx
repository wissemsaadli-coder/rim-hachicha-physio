import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { ApiError } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { useSendTest, type Channel, type MessageLang } from './api';

interface TestSendProps {
  channel: Channel;
  defaultTo: string;
  /** Why a test cannot be sent yet, if it cannot. */
  blockedReason?: string;
}

/** Sends one real message with the saved settings, and shows the provider's answer when it fails. */
export function TestSend({ channel, defaultTo, blockedReason }: TestSendProps) {
  const { t, i18n } = useTranslation();
  const [to, setTo] = useState(defaultTo);
  const [language, setLanguage] = useState<MessageLang>((['fr', 'ar', 'en'].includes(i18n.language) ? i18n.language : 'fr') as MessageLang);
  const send = useSendTest();

  const providerText = send.error instanceof ApiError && send.error.details && typeof send.error.details === 'object' && 'message' in send.error.details
    ? String((send.error.details as { message: unknown }).message)
    : null;

  return (
    <fieldset className="rounded-xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200">
      <legend className="sr-only">{t('messaging.test.title')}</legend>
      <p className="text-sm font-medium text-slate-900" aria-hidden>
        {t('messaging.test.title')}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">{t(`messaging.test.help_${channel}`)}</p>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          send.reset();
          send.mutate({ channel, to: to.trim(), language });
        }}
      >
        <TextField
          wrapperClassName="min-w-48 flex-1"
          label={channel === 'email' ? t('messaging.test.toEmail') : t('messaging.test.toPhone')}
          type={channel === 'email' ? 'email' : 'tel'}
          inputMode={channel === 'email' ? 'email' : 'tel'}
          dir="ltr"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          disabled={Boolean(blockedReason)}
        />
        <SelectField
          wrapperClassName="w-36"
          label={t('messaging.test.language')}
          value={language}
          onChange={(e) => setLanguage(e.target.value as MessageLang)}
          disabled={Boolean(blockedReason)}
        >
          <option value="fr">Français</option>
          <option value="ar">العربية</option>
          <option value="en">English</option>
        </SelectField>
        <Button type="submit" variant="secondary" loading={send.isPending} disabled={Boolean(blockedReason) || !to.trim()}>
          <Send className="size-4 rtl:-scale-x-100" aria-hidden />
          {t('messaging.test.send')}
        </Button>
      </form>
      <div aria-live="polite" className="empty:hidden mt-3">
        {blockedReason && <p className="text-xs text-slate-600">{blockedReason}</p>}
        {send.isSuccess && <Alert variant="success">{t(`messaging.test.sent_${channel}`, { to })}</Alert>}
        {send.isError && (
          <Alert variant="error">
            {errorMessage(t, send.error)}
            {providerText && (
              <span className="mt-1 block font-mono text-xs break-words" dir="ltr">
                {providerText}
              </span>
            )}
          </Alert>
        )}
      </div>
    </fieldset>
  );
}
