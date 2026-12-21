import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import fr from '../i18n/locales/fr.json';
import type { ClinicInfo } from '../lib/types';
import { makeUser, mockApi, renderApp } from './utils';

const clinic: ClinicInfo = { name: 'Kiné du Lac', nameAr: 'عيادة البحيرة', brandColor: 'blue', allowSignup: true, demo: false };
const signedOut = { status: 401, body: { error: { code: 'UNAUTHENTICATED' } } };

function site(info: Partial<ClinicInfo> = {}, more: Parameters<typeof mockApi>[0] = () => undefined) {
  return mockApi((url, init) => {
    const own = more(url, init);
    if (own) return own;
    if (url.pathname === '/api/content/clinic') return { status: 200, body: { clinic: { ...clinic, ...info } } };
    if (url.pathname === '/api/auth/me' || url.pathname === '/api/auth/refresh') return signedOut;
    return undefined;
  });
}

describe('clinic identity', () => {
  it('puts the clinic name, colour and Arabic name on the site', async () => {
    site();
    renderApp('/');
    expect((await screen.findAllByText('Kiné du Lac')).length).toBeGreaterThan(0);
    await waitFor(() => expect(document.title).toBe('Kiné du Lac · Kinésithérapie'));
    expect(document.documentElement.dataset.brand).toBe('blue');
    await i18n.changeLanguage('ar-TN');
    expect((await screen.findAllByText('عيادة البحيرة')).length).toBeGreaterThan(0);
  });

  it('lets the admin change it', async () => {
    let sent: Record<string, unknown> | undefined;
    const settings = { timezone: 'Africa/Tunis', clinicName: 'Kiné du Lac', brandColor: 'teal', allowSignup: true };
    site({}, (url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser({ role: 'admin' }) } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/settings/identity') {
        sent = JSON.parse(String(init.body));
        return { status: 200, body: { settings: { ...settings, ...sent } } };
      }
      return undefined;
    });
    renderApp('/app/clinic');
    const user = userEvent.setup();
    const name = await screen.findByLabelText(fr.clinic.name);
    await user.clear(name);
    await user.type(name, 'Cabinet Olivier');
    await user.click(screen.getByRole('radio', { name: fr.clinic.colors.rose }));
    await user.click(screen.getByRole('checkbox', { name: new RegExp(fr.clinic.allowSignup) }));
    await user.click(screen.getByRole('button', { name: fr.common.save }));
    expect(await screen.findByText(fr.clinic.saved)).toBeInTheDocument();
    expect(sent).toMatchObject({ clinicName: 'Cabinet Olivier', brandColor: 'rose', allowSignup: false, logoId: null });
  });
});

describe('demo accounts on the login page', () => {
  it('are shown on a demo and sign in with one click', async () => {
    let sent: Record<string, unknown> | undefined;
    site({ demo: true }, (url, init) => {
      if (url.pathname === '/api/demo') return { status: 200, body: { password: 'Demo-Pass-2026', accounts: [{ key: 'admin', email: 'hela.karoui@example.com' }, { key: 'patient', email: 'amine.bensalah@example.com' }] } };
      if (url.pathname === '/api/auth/login') {
        sent = JSON.parse(String(init.body));
        return { status: 200, body: { user: makeUser() } };
      }
      return undefined;
    });
    renderApp('/login');
    const panel = await screen.findByRole('region', { name: fr.auth.demoTitle });
    expect(within(panel).getByText('Demo-Pass-2026')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: /amine\.bensalah@example\.com/ }));
    expect(await screen.findByRole('heading', { name: 'Bonjour Amine' })).toBeInTheDocument();
    expect(sent).toEqual({ identifier: 'amine.bensalah@example.com', password: 'Demo-Pass-2026', rememberMe: false });
  });

  it('never appear on a real clinic', async () => {
    const fetchMock = site();
    renderApp('/login');
    expect(await screen.findByRole('link', { name: fr.auth.createAccount })).toBeInTheDocument();
    expect(screen.queryByText(fr.auth.demoTitle)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/demo'))).toBe(false);
  });
});

describe('patient sign-up', () => {
  it('goes from the home page to an account, then to the calendar', async () => {
    let sent: Record<string, unknown> | undefined;
    site({}, (url, init) => {
      if (url.pathname === '/api/auth/register') {
        sent = JSON.parse(String(init.body));
        return { status: 201, body: { user: makeUser() } };
      }
      return undefined;
    });
    // As a real browser reports it.
    await i18n.changeLanguage('fr-FR');
    renderApp('/');
    const user = userEvent.setup();
    await screen.findByText(fr.site.contactTextSignup);
    await user.click(screen.getAllByRole('link', { name: fr.site.bookCta })[0]!);
    await user.click(await screen.findByRole('button', { name: fr.auth.createAccount }));
    expect((await screen.findAllByText(fr.validation.REQUIRED)).length).toBe(3);
    await user.type(screen.getByLabelText(fr.users.firstName), 'Amine');
    await user.type(screen.getByLabelText(fr.users.lastName), 'Ben Salah');
    await user.type(screen.getByLabelText(fr.users.phone), '+216 98 765 432');
    await user.type(screen.getByLabelText(fr.auth.password), 'Amine-Pass-2026');
    await user.click(screen.getByRole('button', { name: fr.auth.createAccount }));
    expect(await screen.findByRole('heading', { level: 1, name: fr.booking.title })).toBeInTheDocument();
    expect(sent).toEqual({ firstName: 'Amine', lastName: 'Ben Salah', phone: '+216 98 765 432', password: 'Amine-Pass-2026', preferredLanguage: 'fr' });
  });

  it('explains when the phone already has an account', async () => {
    site({}, (url) => (url.pathname === '/api/auth/register' ? { status: 409, body: { error: { code: 'DUPLICATE_VALUE', details: { fields: ['phone'] } } } } : undefined));
    renderApp('/register');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(fr.users.firstName), 'Amine');
    await user.type(screen.getByLabelText(fr.users.lastName), 'Ben Salah');
    await user.type(screen.getByLabelText(fr.users.phone), '98765432');
    await user.type(screen.getByLabelText(fr.auth.password), 'Amine-Pass-2026');
    await user.click(screen.getByRole('button', { name: fr.auth.createAccount }));
    expect(await screen.findByRole('alert')).toHaveTextContent(fr.auth.alreadyRegistered);
  });

  it('is not offered when the clinic closed it', async () => {
    site({ allowSignup: false });
    renderApp('/register');
    expect(await screen.findByRole('heading', { name: fr.auth.loginTitle })).toBeInTheDocument();
    expect(await screen.findByText(fr.auth.noAccount)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: fr.auth.createAccount })).not.toBeInTheDocument();
  });
});
