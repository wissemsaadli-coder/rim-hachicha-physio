import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/ui/Badge';

/** On or off, in words as well as colour. */
export function ChannelStatus({ on }: { on: boolean }) {
  const { t } = useTranslation();
  return <Badge tone={on ? 'green' : 'gray'}>{on ? t('messaging.statusOn') : t('messaging.statusOff')}</Badge>;
}
