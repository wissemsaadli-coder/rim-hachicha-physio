import { useClinicBrand } from '../clinic/brand';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { io, type Socket } from 'socket.io-client';
import { ME_QUERY_KEY, useAuth } from '../../auth/AuthContext';
import { refreshSession } from '../../lib/api';
import { playChime, unlockSoundOnFirstGesture } from '../../lib/sound';
import type { AppNotification } from '../../lib/types';
import { useDescribeNotification } from '../notifications/describe';
import { showToast } from '../notifications/toasts';
import { RealtimeContext } from './context';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';
/** Same origin in development (Vite proxies /api), the API's origin when it is hosted elsewhere. */
const SOCKET_ORIGIN = /^https?:\/\//.test(API_URL) ? new URL(API_URL).origin : undefined;
export const SOCKET_PATH = '/api/socket';

/** What each server event makes stale. Events carry ids only; data is refetched through the API. */
const STALE: Record<string, QueryKey[]> = {
  'appointments:changed': [['appointments'], ['notifications'], ['stats']],
  'slots:changed': [['schedule', 'slots']],
  'treatment:changed': [['treatment'], ['invoices', 'unbilled'], ['stats']],
  'invoices:changed': [['invoices'], ['treatment'], ['stats']],
  'patients:changed': [['users'], ['stats']],
  'settings:changed': [['settings'], ['content', 'clinic'], ['stats'], ['messaging']],
};

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const describe = useDescribeNotification();
  const brand = useClinicBrand();
  const [connected, setConnected] = useState(false);

  // Handlers read the latest values without reopening the socket.
  const latest = useRef({ user, describe, navigate, brand });
  useEffect(() => {
    latest.current = { user, describe, navigate, brand };
  });

  useEffect(() => unlockSoundOnFirstGesture(), []);

  const userId = user && !user.mustChangePassword ? user.id : null;
  useEffect(() => {
    if (!userId) return;
    const socket: Socket = io(SOCKET_ORIGIN, { path: SOCKET_PATH, withCredentials: true });
    let everConnected = false;

    const renewAndReconnect = async () => {
      if (await refreshSession()) socket.connect();
      else void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
    };

    socket.on('connect', () => {
      setConnected(true);
      // Something may have changed while we were away: refresh what is on screen.
      if (everConnected) void queryClient.invalidateQueries({ refetchType: 'active' });
      everConnected = true;
    });
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // The server closed it (session ended or permissions changed): renew and come back.
      if (reason === 'io server disconnect') void renewAndReconnect();
    });
    socket.on('connect_error', (err) => {
      setConnected(false);
      if (err.message === 'UNAUTHORIZED') void renewAndReconnect();
    });

    socket.onAny((event: string) => {
      for (const queryKey of STALE[event] ?? []) void queryClient.invalidateQueries({ queryKey });
    });

    socket.on('notification:new', ({ notification }: { notification: AppNotification }) => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      const { user: me, describe: describeNow, navigate: go } = latest.current;
      const prefs = me?.notificationSettings;
      const { text, link } = describeNow(notification);
      showToast({ id: notification.id, text, link });
      if (prefs?.sound !== false) playChime();
      if (prefs?.desktop && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        const system = new Notification(latest.current.brand.name, { body: text, tag: notification.id, icon: latest.current.brand.logoUrl ?? '/favicon.svg' });
        system.onclick = () => {
          window.focus();
          go(link);
          system.close();
        };
      }
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      setConnected(false);
    };
  }, [userId, queryClient]);

  return <RealtimeContext.Provider value={{ connected }}>{children}</RealtimeContext.Provider>;
}
