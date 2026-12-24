import type { LucideIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Bell, CircleUserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBrand } from '@/session/ClinicContext';
import { IconButton } from '@/ui/controls';
import { Logo } from '@/ui/Logo';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { useNotifications } from './data';

/** What the patient tabs and the team tabs have in common. */
export function useTabOptions() {
  const { colors } = useBrand();
  const { bottom } = useSafeAreaInsets();
  return {
    tabBarStyle: { height: 62 + bottom, paddingTop: 4, paddingBottom: bottom + 4 },
    tabBarActiveTintColor: colors[700],
    tabBarInactiveTintColor: C.muted,
    tabBarLabelStyle: { fontSize: 11, lineHeight: 16, fontWeight: '600' as const },
    tabBarAllowFontScaling: false,
    headerTitleAlign: 'left' as const,
    headerTitleStyle: { color: C.text, fontWeight: '700' as const, fontSize: 18 },
    headerStyle: { backgroundColor: '#fff' },
    headerShadowVisible: false,
    sceneStyle: { backgroundColor: C.bg },
    headerLeft: () => (
      <View style={{ paddingStart: 16, paddingEnd: 4 }}>
        <Logo size={32} />
      </View>
    ),
    headerRight: () => <HeaderActions />,
  };
}

export function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color }: { color: unknown }) {
    return <Icon size={23} color={color as string} />;
  };
}

function HeaderActions() {
  const { t } = useTranslation();
  const router = useRouter();
  const unread = useNotifications().data?.unread ?? 0;
  return (
    <View style={{ flexDirection: 'row', paddingEnd: 6 }}>
      <View>
        <IconButton icon={Bell} label={unread ? t('notifications.titleWithCount', { count: unread }) : t('notifications.title')} onPress={() => router.push('/notifications')} />
        {unread > 0 ? (
          <View pointerEvents="none" style={styles.count}>
            <Txt allowFontScaling={false} center color="#fff" style={{ fontSize: 11, lineHeight: 16, fontWeight: '700' }}>
              {unread > 99 ? '99+' : String(unread)}
            </Txt>
          </View>
        ) : null}
      </View>
      <IconButton icon={CircleUserRound} label={t('nav.account')} onPress={() => router.push('/account')} />
    </View>
  );
}

const styles = StyleSheet.create({
  count: { position: 'absolute', top: 3, end: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
});
