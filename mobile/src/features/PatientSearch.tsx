import { fullName, initials } from '@shared/format';
import type { User } from '@shared/types';
import { Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useBrand } from '@/session/ClinicContext';
import { Button, Field } from '@/ui/controls';
import { Badge, Card, Empty, Loaded, Row, Rows } from '@/ui/layout';
import { Txt, ltr } from '@/ui/Txt';
import { usePatients } from './data';

function useDebounce(value: string, ms = 300) {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return late;
}

export function PatientSearch({ onPick }: { onPick: (patient: User) => void }) {
  const { t } = useTranslation();
  const { colors } = useBrand();
  const [text, setText] = useState('');
  const search = useDebounce(text.trim());
  const query = usePatients(search);
  return (
    <View style={{ gap: 16 }}>
      <Field label={t('common.search')} placeholder={t('users.searchPlaceholder')} inputMode="search" autoCorrect={false} value={text} onChangeText={setText} />
      <Loaded query={query}>
        {({ pages }) => {
          const items = pages.flatMap((p) => p.items);
          if (!items.length) return <Empty icon={Users} text={search ? t('common.noResults') : t('users.empty')} />;
          return (
            <>
              <Card flush>
                <Rows>
                  {items.map((u) => (
                    <Row
                      key={u.id}
                      start={
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors[50], alignItems: 'center', justifyContent: 'center' }}>
                          <Txt variant="strong" maxFontSizeMultiplier={1.1} center color={colors[800]} style={{ fontSize: 14 }}>
                            {initials(u)}
                          </Txt>
                        </View>
                      }
                      label={fullName(u)}
                      title={fullName(u)}
                      subtitle={u.phone ? ltr(u.phone) : u.email ? ltr(u.email) : undefined}
                      end={u.selfRegistered ? <Badge tone="gray">{t('users.selfRegistered')}</Badge> : undefined}
                      onPress={() => onPick(u)}
                    />
                  ))}
                </Rows>
              </Card>
              {query.hasNextPage ? <Button small variant="secondary" title={t('app.loadMore')} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
            </>
          );
        }}
      </Loaded>
    </View>
  );
}
