import { useTranslation } from 'react-i18next';
import { Alert } from '../../components/ui/Alert';
import { PageHeader } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { useMessagingSettings } from '../../features/messaging/api';
import { DeliveryLog } from '../../features/messaging/DeliveryLog';
import { EmailCard } from '../../features/messaging/EmailCard';
import { RemindersCard } from '../../features/messaging/RemindersCard';
import { WhatsAppCard } from '../../features/messaging/WhatsAppCard';
import { errorMessage } from '../../lib/errors';

/** Admin only: the Gmail and WhatsApp accounts the clinic sends from, what is sent, and what went out. */
export function MessagingPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error } = useMessagingSettings();

  if (isLoading) {
    return (
      <div className="flex justify-center p-10 text-brand-700">
        <Spinner className="size-6" label={t('common.loading')} />
      </div>
    );
  }
  if (isError || !data) return <Alert variant="error">{errorMessage(t, error)}</Alert>;

  const s = data.settings;
  const none = !s.email.enabled && !s.whatsapp.enabled;

  return (
    <>
      <PageHeader title={t('messaging.title')} description={t('messaging.intro')} />
      <div className="space-y-6">
        {none && <Alert variant="info">{t('messaging.noneOn')}</Alert>}
        {!data.appUrl.startsWith('https://') && <Alert variant="info">{t('messaging.appUrlHint', { url: data.appUrl })}</Alert>}
        <EmailCard settings={s.email} />
        <WhatsAppCard settings={s.whatsapp} suggested={data.suggestedTemplates} />
        <RemindersCard settings={s} />
        <DeliveryLog />
      </div>
    </>
  );
}
