import type { ClinicInfo } from '@shared/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api, askServer, mediaUrl, pointToClinic, signOut } from '@/lib/api';
import { parseClinicUrl } from '@/lib/clinicUrl';
import { BRANDS } from '@/ui/theme';

const KEY = 'clinic';

/** Set at build time for an app made for one clinic: nobody is asked for an address. */
const FIXED = process.env.EXPO_PUBLIC_CLINIC_URL;

export interface SavedClinic {
  url: string;
  info: ClinicInfo;
}

interface ClinicContextValue {
  clinic: SavedClinic | null;
  /** False when the app was built for one clinic. */
  canChange: boolean;
  choose: (clinic: SavedClinic) => Promise<void>;
  leave: () => Promise<void>;
}

const ClinicContext = createContext<ClinicContextValue | null>(null);

/** Asks a server who it is. Fails unless it is one of our clinics. */
export async function lookUpClinic(url: string): Promise<SavedClinic> {
  const { clinic } = await askServer<{ clinic?: ClinicInfo }>(url, '/content/clinic');
  if (typeof clinic?.name !== 'string' || !(clinic.brandColor in BRANDS)) throw new Error('NOT_A_CLINIC');
  return { url, info: clinic };
}

/** The clinic remembered on this phone. Called once, before the first screen. */
export async function restoreClinic(): Promise<SavedClinic | null> {
  let saved: SavedClinic | null = null;
  try {
    saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as SavedClinic | null;
  } catch {
    /* start over */
  }
  if (FIXED) {
    const parsed = parseClinicUrl(FIXED);
    if (!('url' in parsed)) throw new Error('EXPO_PUBLIC_CLINIC_URL is not a valid address');
    if (saved?.url !== parsed.url) {
      saved = { url: parsed.url, info: { name: 'Physiotherapy', brandColor: 'teal', allowSignup: false, demo: false } };
    }
  }
  await pointToClinic(saved?.url ?? null);
  return saved;
}

export function ClinicProvider({ initial, children }: { initial: SavedClinic | null; children: ReactNode }) {
  const [clinic, setClinic] = useState(initial);
  const queryClient = useQueryClient();

  const choose = useCallback(async (next: SavedClinic) => {
    await pointToClinic(next.url);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    setClinic(next);
  }, []);

  const leave = useCallback(async () => {
    await signOut();
    await AsyncStorage.removeItem(KEY);
    await pointToClinic(null);
    setClinic(null);
    queryClient.removeQueries();
  }, [queryClient]);

  // The name, colour or logo may have changed since the last visit.
  const { data } = useQuery({
    queryKey: ['content', 'clinic', clinic?.url],
    queryFn: () => api.get<{ clinic: ClinicInfo }>('/content/clinic').then((r) => r.clinic),
    enabled: Boolean(clinic),
    staleTime: 10 * 60_000,
  });
  useEffect(() => {
    if (!data?.name) return;
    setClinic((c) => {
      if (!c) return c;
      const next = { ...c, info: data };
      void AsyncStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, [data]);

  const value = useMemo(() => ({ clinic, canChange: !FIXED, choose, leave }), [clinic, choose, leave]);
  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>;
}

export function useClinic(): ClinicContextValue {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used inside <ClinicProvider>');
  return ctx;
}

/** Name, logo and colours of the clinic for the current language. */
export function useBrand() {
  const { i18n } = useTranslation();
  const { clinic } = useClinic();
  const info = clinic?.info;
  return {
    name: (i18n.resolvedLanguage === 'ar' && info?.nameAr) || info?.name || 'Physiotherapy',
    logo: info?.logoUrl ? mediaUrl(info.logoUrl) : null,
    colors: BRANDS[info?.brandColor ?? 'teal'] ?? BRANDS.teal,
  };
}
