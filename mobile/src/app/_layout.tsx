import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { RealtimeProvider } from '@/features/RealtimeProvider';
import { startI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { AuthProvider, useAuth } from '@/session/AuthContext';
import { ClinicProvider, restoreClinic, useBrand, useClinic, type SavedClinic } from '@/session/ClinicContext';
import { Loading } from '@/ui/layout';
import { C } from '@/ui/theme';

export { ErrorBoundary } from 'expo-router';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Only a failed connection is worth trying again; a refusal stays a refusal.
      retry: (count, err) => count < 2 && err instanceof ApiError && (err.status === 0 || err.status >= 500),
    },
  },
});

export default function RootLayout() {
  const [boot, setBoot] = useState<{ clinic: SavedClinic | null } | null>(null);
  useEffect(() => {
    void (async () => {
      const [clinic] = await Promise.all([restoreClinic(), startI18n()]);
      setBoot({ clinic });
    })();
  }, []);
  if (!boot) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <ClinicProvider initial={boot.clinic}>
        <AuthProvider>
          <RealtimeProvider>
            <Screens />
          </RealtimeProvider>
        </AuthProvider>
      </ClinicProvider>
    </QueryClientProvider>
  );
}

function Screens() {
  const { t } = useTranslation();
  const { clinic } = useClinic();
  const { user, isLoading } = useAuth();
  const { colors } = useBrand();

  useEffect(() => {
    if (!isLoading) void SplashScreen.hideAsync();
  }, [isLoading]);
  if (isLoading) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.bg }}><Loading /></View>;

  const ready = Boolean(user && !user.mustChangePassword);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors[700],
          headerTitleStyle: { color: C.text, fontWeight: '600' },
          headerStyle: { backgroundColor: '#fff' },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Protected redirectTo="/" guard={!clinic}>
          <Stack.Screen name="connect" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected redirectTo="/" guard={Boolean(clinic) && !user}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="register" options={{ title: t('auth.createAccount') }} />
        </Stack.Protected>
        <Stack.Protected redirectTo="/" guard={Boolean(user?.mustChangePassword)}>
          <Stack.Screen name="change-password" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected redirectTo="/" guard={ready && user?.role === 'client'}>
          <Stack.Screen name="patient/(tabs)" options={{ headerShown: false, title: t('app.tabs.home') }} />
          <Stack.Screen name="patient/bill/[id]" options={{ title: t('billing.invoice') }} />
        </Stack.Protected>
        <Stack.Protected redirectTo="/" guard={ready && user?.role !== 'client'}>
          <Stack.Screen name="team/(tabs)" options={{ headerShown: false, title: t('app.tabs.today') }} />
          <Stack.Screen name="team/bill/[id]" options={{ title: t('billing.invoice') }} />
          <Stack.Screen name="team/patient/[id]" options={{ title: t('treatment.patientFile') }} />
          <Stack.Screen name="team/patient/new" options={{ title: t('users.newClient') }} />
          <Stack.Screen name="team/session" options={{ title: t('treatment.recordSession') }} />
        </Stack.Protected>
        <Stack.Protected redirectTo="/" guard={ready}>
          <Stack.Screen name="account" options={{ title: t('account.title') }} />
          <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
        </Stack.Protected>
      </Stack>
    </View>
  );
}
