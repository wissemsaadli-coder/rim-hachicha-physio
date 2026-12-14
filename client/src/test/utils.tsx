import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { createQueryClient } from '../lib/queryClient';
import { AppRoutes } from '../routes';
import { AuthProvider } from '../auth/AuthContext';
import type { User } from '../lib/types';

type Handler = (url: URL, init: RequestInit) => { status: number; body?: unknown } | undefined;

/** Replaces fetch with a tiny router of fake API responses. Unmatched calls return 404. */
export function mockApi(handler: Handler) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const res = handler(url, init) ?? { status: 404, body: { error: { code: 'NOT_FOUND' } } };
    return new Response(res.status === 204 ? null : JSON.stringify(res.body ?? {}), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'u1',
    role: 'client',
    firstName: 'Amine',
    lastName: 'Ben Salah',
    phone: '+21698765432',
    preferredLanguage: 'fr',
    permissions: [],
    isActive: true,
    mustChangePassword: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function renderApp(path: string) {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
