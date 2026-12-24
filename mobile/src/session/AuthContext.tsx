import type { Permission, User } from '@shared/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { changeLanguage, currentLanguage, hasChosenLanguage } from '@/i18n';
import { ApiError, api, hasSession, setSessionExpiredHandler, signIn, signOut, signUp } from '@/lib/api';
import { useClinic } from './ClinicContext';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  /** The server could not say who is signed in, e.g. without a connection. */
  isUnreachable: boolean;
  retry: () => void;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: Record<string, unknown>) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ME = ['auth', 'me'] as const;

async function fetchMe(): Promise<User | null> {
  if (!hasSession()) return null;
  try {
    return (await api.get<{ user: User }>('/auth/me')).user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { clinic } = useClinic();
  const query = useQuery({ queryKey: ME, queryFn: fetchMe, enabled: Boolean(clinic), staleTime: 5 * 60_000, retry: false });
  const user = clinic ? (query.data ?? null) : null;

  /** Everything loaded for the previous person is dropped, so it can never show for the next one. */
  const switchUser = useCallback(
    (next: User | null) => {
      void queryClient.cancelQueries();
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' && q.queryKey[0] !== 'content' });
      queryClient.setQueryData(ME, next);
    },
    [queryClient],
  );

  useEffect(() => setSessionExpiredHandler(() => switchUser(null)), [switchUser]);

  const enter = useCallback(
    async (next: User) => {
      const follow = !(await hasChosenLanguage()) && next.preferredLanguage !== currentLanguage();
      switchUser(next);
      // The first time on this phone, speak the language saved on the account.
      if (follow) await changeLanguage(next.preferredLanguage);
    },
    [switchUser],
  );

  const login = useCallback(async (identifier: string, password: string) => enter(await signIn(identifier, password)), [enter]);
  const register = useCallback(async (input: Record<string, unknown>) => switchUser(await signUp(input)), [switchUser]);
  const logout = useCallback(async () => {
    await signOut();
    switchUser(null);
  }, [switchUser]);
  const setUser = useCallback((u: User) => queryClient.setQueryData(ME, u), [queryClient]);
  const { refetch, isLoading, isError } = query;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isUnreachable: isError && !user,
      retry: () => void refetch(),
      login,
      register,
      logout,
      setUser,
      can: (p) => Boolean(user?.permissions.includes(p)),
    }),
    [user, isLoading, isError, refetch, login, register, logout, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
