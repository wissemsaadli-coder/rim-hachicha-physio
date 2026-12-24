import type { User } from '@shared/types';
import { clearTokens, loadTokens, saveTokens, type Tokens } from './tokenStore';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
    this.name = 'ApiError';
  }

  /** Field-level validation errors, keyed by field path. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const d of this.details as { path?: unknown; code: string }[]) {
        if (typeof d?.path === 'string' && !out[d.path]) out[d.path] = d.code;
      }
    }
    return out;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

const TIMEOUT_MS = 20_000;

let base = '';
let tokens: Tokens | null = null;
/** Changes with every sign-in, sign-out or clinic, so a late answer never revives an ended session. */
let epoch = 0;
let refreshing: Promise<RefreshResult> | null = null;
let onSessionExpired: (() => void) | undefined;

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

export const clinicBase = () => base;
export const accessToken = () => tokens?.accessToken;
export const hasSession = () => tokens !== null;

/** Points the app at a clinic, with the session saved for that clinic if there is one. */
export async function pointToClinic(url: string | null) {
  epoch += 1;
  refreshing = null;
  base = url ?? '';
  tokens = null;
  if (!url) return clearTokens();
  const saved = await loadTokens();
  if (saved?.clinic === url) tokens = saved.tokens;
  // Tokens of another clinic, or left by an earlier installation, are of no use here.
  else if (saved) await clearTokens();
}

async function setTokens(next: Tokens | null) {
  tokens = next;
  if (next) await saveTokens({ clinic: base, tokens: next });
  else await clearTokens();
}

async function send(origin: string, path: string, options: RequestOptions, token?: string): Promise<Response> {
  const { method = 'GET', body, query, signal } = options;
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const abort = new AbortController();
  const stop = () => abort.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  signal?.addEventListener('abort', stop);
  try {
    return await fetch(`${origin}/api${path}${qs ? `?${qs}` : ''}`, {
      method,
      signal: abort.signal,
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-Client': 'mobile',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { error?: { code?: string; details?: unknown } } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'INTERNAL_ERROR', data?.error?.details);
  return data as T;
}

export type RefreshResult = 'ok' | 'expired' | 'offline';

/**
 * Renews the session. Only one at a time, as each refresh token works once.
 * Being offline is not being signed out: the session is kept for later.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (refreshing) return refreshing;
  const started = epoch;
  const current = tokens;
  if (!current) return Promise.resolve('expired');
  const run = (async (): Promise<RefreshResult> => {
    try {
      const res = await send(base, '/auth/refresh', { method: 'POST', body: { refreshToken: current.refreshToken } });
      if (epoch !== started) return 'expired';
      if (res.status === 401 || res.status === 403) {
        await setTokens(null);
        return 'expired';
      }
      const data = await read<{ tokens?: Tokens }>(res);
      if (epoch !== started || !data?.tokens) return 'expired';
      await setTokens(data.tokens);
      return 'ok';
    } catch {
      return 'offline';
    }
  })();
  refreshing = run;
  void run.finally(() => {
    if (refreshing === run) refreshing = null;
  });
  return run;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const started = epoch;
  const used = tokens?.accessToken;
  let res = await send(base, path, options, used);
  if (res.status === 401 && used && epoch === started) {
    // Another request may have renewed the session while this one was on its way.
    const result = tokens && tokens.accessToken !== used ? 'ok' : await refreshSession();
    if (result === 'offline') throw new ApiError(0, 'NETWORK_ERROR');
    if (result === 'ok' && epoch === started) res = await send(base, path, options, tokens?.accessToken);
    if (res.status === 401 && epoch === started) onSessionExpired?.();
  }
  return read<T>(res);
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
};

/** Asks a server, not chosen yet, a public question. */
export async function askServer<T>(origin: string, path: string): Promise<T> {
  return read<T>(await send(origin, path, {}));
}

interface Session {
  user: User;
  tokens?: Tokens;
}

async function openSession(path: string, body: unknown): Promise<User> {
  const started = epoch;
  const session = await read<Session>(await send(base, path, { method: 'POST', body }));
  // A server older than the app signs browsers in only.
  if (!session?.tokens) throw new ApiError(0, 'SERVER_OUTDATED');
  if (epoch !== started) throw new ApiError(0, 'NETWORK_ERROR');
  epoch += 1;
  refreshing = null;
  await setTokens(session.tokens);
  return session.user;
}

export const signIn = (identifier: string, password: string) => openSession('/auth/login', { identifier: identifier.trim(), password, rememberMe: true });
export const signUp = (input: Record<string, unknown>) => openSession('/auth/register', input);

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const started = epoch;
  const data = await api.post<{ tokens?: Tokens }>('/auth/change-password', { currentPassword, newPassword });
  if (data?.tokens && epoch === started) await setTokens(data.tokens);
}

/** Forgets the session on this phone at once; the server is told if it can be reached. */
export async function signOut(): Promise<void> {
  const refreshToken = tokens?.refreshToken;
  const origin = base;
  epoch += 1;
  refreshing = null;
  await setTokens(null);
  if (refreshToken) void send(origin, '/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => undefined);
}

/** Media addresses from the API are root-relative. */
export function mediaUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${base}${path}`;
}
