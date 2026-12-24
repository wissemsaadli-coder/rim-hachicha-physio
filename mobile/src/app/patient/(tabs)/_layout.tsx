import { Tabs } from 'expo-router';
import { CalendarCheck, CalendarPlus, ClipboardList, House, Receipt } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { tabIcon, useTabOptions } from '@/features/tabs';
import { useBrand } from '@/session/ClinicContext';

export default function PatientTabs() {
  const { t } = useTranslation();
  const { name } = useBrand();
  return (
    <Tabs screenOptions={useTabOptions()}>
      <Tabs.Screen name="home" options={{ title: t('app.tabs.home'), headerTitle: name, tabBarIcon: tabIcon(House) }} />
      <Tabs.Screen name="book" options={{ title: t('app.tabs.book'), headerTitle: t('booking.title'), tabBarIcon: tabIcon(CalendarPlus) }} />
      <Tabs.Screen name="appointments" options={{ title: t('app.tabs.appointments'), headerTitle: t('appointments.myTitle'), tabBarIcon: tabIcon(CalendarCheck) }} />
      <Tabs.Screen name="treatment" options={{ title: t('app.tabs.treatment'), headerTitle: t('treatment.myTitle'), tabBarIcon: tabIcon(ClipboardList) }} />
      <Tabs.Screen name="bills" options={{ title: t('app.tabs.bills'), headerTitle: t('billing.myTitle'), tabBarIcon: tabIcon(Receipt) }} />
    </Tabs>
  );
}
