import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthShell } from '@/features/AuthShell';
import { ApiError } from '@/lib/api';
import { parseClinicUrl } from '@/lib/clinicUrl';
import { lookUpClinic, useClinic, type SavedClinic } from '@/session/ClinicContext';
import { Button, Field } from '@/ui/controls';
import { Card } from '@/ui/layout';
import { BRANDS } from '@/ui/theme';
import { Txt, ltr, own } from '@/ui/Txt';

/**
 * First start: which clinic? Also opened by a link such as
 * physiotherapy://connect?url=www.mon-cabinet.tn, which only fills in the
 * address: the person always sees the clinic's name before going on.
 */
export default function Connect() {
  const { t, i18n } = useTranslation();
  const { choose } = useClinic();
  const { url } = useLocalSearchParams<{ url?: string }>();
  const [address, setAddress] = useState(typeof url === 'string' ? url : '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<SavedClinic | null>(null);

  const search = async () => {
    const parsed = parseClinicUrl(address);
    if ('problem' in parsed) return setError(t(`app.connect.errors.${parsed.problem}`));
    setError(undefined);
    setBusy(true);
    try {
      setFound(await lookUpClinic(parsed.url));
    } catch (err) {
      const limited = err instanceof ApiError && err.code === 'TOO_MANY_REQUESTS';
      setError(limited ? t('errors.TOO_MANY_REQUESTS') : t('app.connect.errors.NOT_FOUND'));
    } finally {
      setBusy(false);
    }
  };

  if (found) {
    const name = (i18n.resolvedLanguage === 'ar' && found.info.nameAr) || found.info.name;
    return (
      <AuthShell title={t('app.connect.found')}>
        <Card style={{ borderStartWidth: 5, borderStartColor: BRANDS[found.info.brandColor][700] }}>
          <Txt variant="heading">{name}</Txt>
          {found.info.address ? <Txt>{own(found.info.address)}</Txt> : null}
          <Txt variant="small">{ltr(found.url)}</Txt>
        </Card>
        <Button title={t('app.connect.yes')} onPress={() => void choose(found)} />
        <Button variant="secondary" title={t('app.connect.no')} onPress={() => setFound(null)} />
      </AuthShell>
    );
  }
  return (
    <AuthShell title={t('app.connect.title')} subtitle={t('app.connect.intro')}>
      <Field
        label={t('app.connect.address')}
        placeholder={t('app.connect.placeholder')}
        hint={t('app.connect.help')}
        error={error}
        latin
        inputMode="url"
        returnKeyType="go"
        value={address}
        onChangeText={setAddress}
        onSubmitEditing={() => void search()}
      />
      <Button title={t('app.connect.continue')} loading={busy} disabled={!address.trim()} onPress={() => void search()} />
    </AuthShell>
  );
}
