import { fmtDateTime } from '@shared/datetime';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useClock, useMarkAllRead, useNotifications } from '@/features/data';
import { useDescribeNotification } from '@/features/notifications';
import { useBrand } from '@/session/ClinicContext';
import { Button } from '@/ui/controls';
import { Card, Empty, Loaded, Row, Rows, Screen } from '@/ui/layout';

export default function Notifications() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useBrand();
  const { tz, lang } = useClock();
  const query = useNotifications();
  const markRead = useMarkAllRead();
  const describe = useDescribeNotification();
  return (
    <Screen>
      <Loaded query={query}>
        {({ items, unread }) =>
          items.length === 0 ? (
            <Empty icon={Bell} text={t('notifications.empty')} />
          ) : (
            <>
              {unread > 0 ? <Button small variant="secondary" title={t('notifications.markAllRead')} loading={markRead.isPending} onPress={() => markRead.mutate()} /> : null}
              <Card flush>
                <Rows>
                  {items.map((n) => {
                    const { text, href } = describe(n);
                    return (
                      <Row
                        key={n.id}
                        start={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: n.readAt ? 'transparent' : colors[600] }} />}
                        title={text}
                        subtitle={fmtDateTime(n.createdAt, tz, lang)}
                        onPress={() => router.navigate(href)}
                      />
                    );
                  })}
                </Rows>
              </Card>
            </>
          )
        }
      </Loaded>
    </Screen>
  );
}
