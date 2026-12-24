import type { Permission } from '@shared/types';
import { Tabs } from 'expo-router';
import { CalendarDays, Receipt, Sun, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { usePendingRequests } from '@/features/data';
import { tabIcon, useTabOptions } from '@/features/tabs';
import { useAuth } from '@/session/AuthContext';
import { useBrand } from '@/session/ClinicContext';

/** Each tab shows only to those who hold the permission the server asks for. */
export default function TeamTabs() {
  const { t } = useTranslation();
  const { name } = useBrand();
  const { can } = useAuth();
  const pending = usePendingRequests(can('appointments.read')).data?.length ?? 0;
  const only = (p: Permission) => (can(p) ? {} : { href: null });
  return (
    <Tabs screenOptions={useTabOptions()}>
      <Tabs.Screen name="home" options={{ title: t('app.tabs.today'), headerTitle: name, tabBarIcon: tabIcon(Sun), tabBarBadge: pending || undefined }} />
      <Tabs.Screen name="agenda" options={{ title: t('app.tabs.agenda'), tabBarIcon: tabIcon(CalendarDays), ...only('appointments.read') }} />
      <Tabs.Screen name="patients" options={{ title: t('app.tabs.patients'), tabBarIcon: tabIcon(Users), ...only('patients.read') }} />
      <Tabs.Screen name="billing" options={{ title: t('app.tabs.billing'), tabBarIcon: tabIcon(Receipt), ...only('billing.read') }} />
    </Tabs>
  );
}
