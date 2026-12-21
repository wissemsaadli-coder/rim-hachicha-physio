import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import en from '../i18n/locales/en.json';
import fr from '../i18n/locales/fr.json';
import ar from '../i18n/locales/ar.json';
import { makeUser, mockApi, renderApp } from './utils';

const unauthenticated = (url: URL) =>
  url.pathname === '/api/auth/me' ? { status: 401, body: { error: { code: 'UNAUTHENTICATED' } } } : undefined;

// Plural forms differ per language (Arabic has six), so compare the base key.
const PLURAL = /_(zero|one|two|few|many|other)$/;
function keys(obj: object, prefix = ''): string[] {
  const all = Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`.replace(PLURAL, '')]));
  return [...new Set(all)];
}

describe('translations', () => {
  it('have the same keys in French, Arabic and English', () => {
    const base = keys(fr).sort();
    expect(keys(en).sort()).toEqual(base);
    expect(keys(ar).sort()).toEqual(base);
  });

  it('switch the page to right-to-left for Arabic', async () => {
    await i18n.changeLanguage('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    await i18n.changeLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});

describe('public site', () => {
  it('renders the home page with a link to the patient area', async () => {
    mockApi(unauthenticated);
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(fr.home.heroTitle);
    expect(screen.getAllByRole('link', { name: fr.nav.patientArea }).length).toBeGreaterThan(0);
  });
});

describe('login', () => {
  it('sends unauthenticated visitors of /app to the login page', async () => {
    mockApi(unauthenticated);
    renderApp('/app/clients');
    expect(await screen.findByRole('heading', { name: fr.auth.loginTitle })).toBeInTheDocument();
  });

  it('shows a translated error for wrong credentials', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/auth/login') return { status: 401, body: { error: { code: 'INVALID_CREDENTIALS' } } };
      return unauthenticated(url);
    });
    renderApp('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(fr.auth.identifier), 'amine@example.com');
    await user.type(screen.getByLabelText(fr.auth.password), 'wrong-password-1');
    await user.click(screen.getByRole('button', { name: fr.auth.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(fr.errors.INVALID_CREDENTIALS);
  });

  it('signs in, sends the CSRF header and opens the dashboard', async () => {
    let signedIn = false;
    const fetchMock = mockApi((url, init) => {
      if (url.pathname === '/api/auth/login') {
        signedIn = true;
        return { status: 200, body: { user: makeUser() } };
      }
      if (url.pathname === '/api/auth/me') {
        return signedIn ? { status: 200, body: { user: makeUser() } } : unauthenticated(url);
      }
      void init;
      return undefined;
    });
    renderApp('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(fr.auth.identifier), '+21698765432');
    await user.type(screen.getByLabelText(fr.auth.password), 'Sup3r-Secret-Pass');
    await user.click(screen.getByRole('button', { name: fr.auth.submit }));

    expect(await screen.findByRole('heading', { name: 'Bonjour Amine' })).toBeInTheDocument();
    const loginCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/auth/login'))!;
    const headers = loginCall[1]!.headers as Record<string, string>;
    expect(headers['X-Requested-With']).toBe('XMLHttpRequest');
    expect(loginCall[1]!.credentials).toBe('include');
  });

  it('signs out back to the login page, even when the server cannot be reached', async () => {
    for (const logoutStatus of [204, 500]) {
      let signedIn = true;
      mockApi((url) => {
        if (url.pathname === '/api/auth/logout') {
          signedIn = false;
          return { status: logoutStatus, body: {} };
        }
        if (url.pathname === '/api/auth/me') return signedIn ? { status: 200, body: { user: makeUser() } } : unauthenticated(url);
        if (url.pathname === '/api/auth/refresh') return unauthenticated(url);
        return undefined;
      });
      const { unmount } = renderApp('/app');
      expect(await screen.findByRole('heading', { name: 'Bonjour Amine' })).toBeInTheDocument();
      await userEvent.click(screen.getAllByRole('button', { name: fr.nav.logout })[0]!);
      expect(await screen.findByRole('heading', { name: fr.auth.loginTitle })).toBeInTheDocument();
      expect(screen.queryByText('Bonjour Amine')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('forces a password change for temporary passwords', async () => {
    mockApi((url) => (url.pathname === '/api/auth/me' ? { status: 200, body: { user: makeUser({ mustChangePassword: true }) } } : undefined));
    renderApp('/app');
    expect(await screen.findByText(fr.auth.mustChangePassword)).toBeInTheDocument();
  });

  it('validates the new password on the client', async () => {
    mockApi((url) => (url.pathname === '/api/auth/me' ? { status: 200, body: { user: makeUser({ mustChangePassword: true }) } } : undefined));
    renderApp('/change-password');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(fr.auth.currentPassword), 'Temp-pass-123');
    await user.type(screen.getByLabelText(fr.auth.newPassword), 'short');
    await user.type(screen.getByLabelText(fr.auth.confirmPassword), 'different');
    await user.click(screen.getByRole('button', { name: fr.auth.changePasswordTitle }));
    expect(await screen.findByText(fr.validation.PASSWORD_TOO_SHORT)).toBeInTheDocument();
    expect(screen.getByText(fr.validation.PASSWORDS_DONT_MATCH)).toBeInTheDocument();
  });
});

describe('role-based navigation', () => {
  it('hides management pages from patients', async () => {
    mockApi((url) => (url.pathname === '/api/auth/me' ? { status: 200, body: { user: makeUser() } } : undefined));
    renderApp('/app/clients');
    // Redirected to the overview, with no Patients or Team links.
    expect(await screen.findByRole('heading', { name: 'Bonjour Amine' })).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: fr.nav.mainNavigation })[0]!;
    expect(within(nav).queryByRole('link', { name: fr.nav.clients })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: fr.nav.team })).not.toBeInTheDocument();
  });

  it('shows the patient list to staff with permission, but not the team page', async () => {
    const staff = makeUser({ id: 's1', role: 'staff', firstName: 'Sana', permissions: ['patients.read'] });
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: staff } };
      if (url.pathname === '/api/users') {
        return { status: 200, body: { items: [makeUser()], total: 1, page: 1, limit: 20, pages: 1 } };
      }
      return undefined;
    });
    renderApp('/app/clients');
    expect(await screen.findByText('Amine Ben Salah')).toBeInTheDocument();
    // No create button without patients.write
    expect(screen.queryByRole('button', { name: fr.users.newClient })).not.toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: fr.nav.mainNavigation })[0]!;
    expect(within(nav).queryByRole('link', { name: fr.nav.team })).not.toBeInTheDocument();
  });
});

describe('creating a patient', () => {
  it('requires a phone or email, then shows the temporary password', async () => {
    const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Hela', permissions: ['patients.read', 'patients.write'] });
    let postedBody: Record<string, unknown> | undefined;
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/users' && init.method === 'POST') {
        postedBody = JSON.parse(String(init.body));
        return { status: 201, body: { user: makeUser({ id: 'c9', firstName: 'Yasmine', lastName: 'Gharbi' }), temporaryPassword: 'Abc123xyz789' } };
      }
      if (url.pathname === '/api/users') return { status: 200, body: { items: [], total: 0, page: 1, limit: 20, pages: 0 } };
      return undefined;
    });

    renderApp('/app/clients');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: fr.users.newClient }));
    await user.type(screen.getByLabelText(fr.users.firstName), 'Yasmine');
    await user.type(screen.getByLabelText(fr.users.lastName), 'Gharbi');
    await user.click(screen.getByRole('button', { name: fr.common.create }));
    expect(await screen.findByText(fr.validation.EMAIL_OR_PHONE_REQUIRED)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Téléphone/), '+216 55 000 111');
    await user.click(screen.getByRole('button', { name: fr.common.create }));

    expect(await screen.findByText('Abc123xyz789')).toBeInTheDocument();
    expect(postedBody).toMatchObject({ role: 'client', firstName: 'Yasmine', phone: '+216 55 000 111' });
    expect(postedBody).not.toHaveProperty('email');
  });
});
