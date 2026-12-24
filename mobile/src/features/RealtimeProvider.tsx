import type { AppNotification } from '@shared/types';
import { focusManager, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { accessToken, clinicBase, refreshSession } from '@/lib/api';
import { useAuth } from '@/session/AuthContext';
import { useBrand } from '@/session/ClinicContext';
import { C } from '@/ui/theme';
import { Txt } from '@/ui/Txt';
import { useDescribeNotification } from './notifications';
import { RealtimeContext } from './RealtimeContext';

/** What each server event makes stale. Events carry ids only; data is loaded again through the API. */
const STALE: Record<string, QueryKey[]> = {
  'appointments:changed': [['appointments'], ['notifications']],
  'slots:changed': [['schedule', 'slots']],
  'treatment:changed': [['treatment']],
  'invoices:changed': [['invoices'], ['treatment']],
  'patients:changed': [['users']],
  'settings:changed': [['settings'], ['content', 'clinic']],
  'notification:new': [['notifications']],
};

/** Live updates while the app is open, and a banner for each new notification. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [news, setNews] = useState<AppNotification | null>(null);
  const userId = user && !user.mustChangePassword ? user.id : null;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!userId) return;
    const socket = io(clinicBase(), {
      path: '/api/socket',
      transports: ['websocket'],
      autoConnect: false,
      // Asked at each connection, so a reconnection uses the renewed token.
      auth: (give) => give({ token: accessToken() }),
    });
    let everConnected = false;
    let closed = false;

    const renew = async () => {
      const result = await refreshSession();
      if (closed) return;
      if (result === 'ok') socket.connect();
      else if (result === 'expired') void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      else retry = setTimeout(() => void renew(), 15_000);
    };
    let retry: ReturnType<typeof setTimeout> | undefined;

    socket.on('connect', () => {
      setConnected(true);
      // Something may have changed while the phone was asleep or offline.
      if (everConnected) void queryClient.invalidateQueries({ refetchType: 'active' });
      everConnected = true;
    });
    socket.on('disconnect', (reason) => {
      setConnected(false);
      if (reason === 'io server disconnect') void renew();
    });
    socket.on('connect_error', (err) => {
      setConnected(false);
      if (err.message === 'UNAUTHORIZED') void renew();
    });
    socket.onAny((event: string, payload?: { notification?: AppNotification }) => {
      for (const queryKey of STALE[event] ?? []) void queryClient.invalidateQueries({ queryKey });
      if (event === 'notification:new' && payload?.notification) setNews(payload.notification);
    });

    // No connection is held in the background: it would drain the battery, and the phone would cut it.
    const follow = (state: string) => {
      if (state === 'background') socket.disconnect();
      else if (state === 'active' && !socket.active) socket.connect();
    };
    follow(AppState.currentState === 'background' ? 'background' : 'active');
    const sub = AppState.addEventListener('change', follow);

    return () => {
      closed = true;
      clearTimeout(retry);
      sub.remove();
      socket.offAny();
      socket.removeAllListeners();
      socket.disconnect();
      setConnected(false);
      setNews(null);
    };
  }, [userId, queryClient]);

  const value = useMemo(() => ({ connected }), [connected]);
  return (
    <RealtimeContext.Provider value={value}>
      {children}
      {news && userId ? <Banner key={news.id} notification={news} onDone={() => setNews(null)} /> : null}
    </RealtimeContext.Provider>
  );
}

function Banner({ notification, onDone }: { notification: AppNotification; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useBrand();
  const describe = useDescribeNotification();
  const { text, href } = describe(notification);
  useEffect(() => {
    const timer = setTimeout(onDone, 7000);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        style={styles.banner}
        onPress={() => {
          onDone();
          router.navigate(href);
        }}
      >
        <Bell size={20} color={colors[700]} />
        <Txt color={C.text} style={{ flex: 1 }}>
          {text}
        </Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', start: 12, end: 12, alignItems: 'center' },
  banner: { width: '100%', maxWidth: 560, flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14, boxShadow: '0 8px 24px rgba(15,23,42,0.18)' },
});
