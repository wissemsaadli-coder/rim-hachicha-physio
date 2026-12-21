import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, api, setSessionExpiredHandler } from '../lib/api';
import type { Language, Permission, User } from '../lib/types';

interface LoginInput {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

interface RegisterInput {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  password: string;
  preferredLanguage: Language;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<User>;
  /** Opens a patient account and signs it in. */
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);
export const ME_QUERY_KEY = ['auth', 'me'] as const;

async function fetchMe(): Promise<User | null> {
  try {
    const res = await api.get<{ user: User }>('/auth/me');
    return res.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { i18n } = useTranslation();

  const { data: user = null, isLoading } = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const setUser = useCallback((u: User | null) => queryClient.setQueryData(ME_QUERY_KEY, u), [queryClient]);

  /**
   * Switches the signed-in person. Everything cached for the previous one is
   * dropped, but the session query itself is only overwritten: clearing it
   * would detach the components watching it and leave the old user on screen.
   */
  const switchUser = useCallback(
    (u: User | null) => {
      void queryClient.cancelQueries();
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_QUERY_KEY[0] });
      setUser(u);
    },
    [queryClient, setUser],
  );

  useEffect(() => {
    setSessionExpiredHandler(() => switchUser(null));
  }, [switchUser]);

  // Follow the language saved on the account the first time the user signs in on a device.
  useEffect(() => {
    if (user && !localStorage.getItem('lang') && user.preferredLanguage !== i18n.resolvedLanguage) {
      void i18n.changeLanguage(user.preferredLanguage);
    }
  }, [user, i18n]);

  const loginMutation = useMutation({
    mutationFn: (input: LoginInput) => api.post<{ user: User }>('/auth/login', input),
  });

  const login = useCallback(
    async (input: LoginInput) => {
      const { user: u } = await loginMutation.mutateAsync(input);
      switchUser(u);
      return u;
    },
    [loginMutation, switchUser],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const { user: u } = await api.post<{ user: User }>('/auth/register', input);
      switchUser(u);
      return u;
    },
    [switchUser],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Signed out locally anyway; the server session ends at its own expiry.
    } finally {
      switchUser(null);
    }
  }, [switchUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      login,
      register,
      logout,
      setUser,
      can: (p) => Boolean(user?.permissions.includes(p)),
    }),
    [user, isLoading, login, register, logout, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
