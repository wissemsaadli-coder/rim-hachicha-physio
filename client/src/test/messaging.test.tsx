import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { MessagingSettings, MessageLog } from '../features/messaging/api';
import { makeUser, mockApi, renderApp } from './utils';

const clinic = { timezone: 'Africa/Tunis', sessionDurationMinutes: 60, defaultCapacity: 3, bookingWindowDays: 60 };
const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Hela', lastName: 'Karoui', email: 'hela@example.com' });

const baseSettings = (): MessagingSettings => ({
  email: { enabled: false, gmailAddress: '', senderName: '', appPasswordSet: false },
  whatsapp: {
    enabled: false,
    phoneNumberId: '',
    accessTokenSet: false,
    apiVersion: 'v26.0',
    defaultCountryCode: '216',
    templates: {},
    languages: { fr: 'fr', ar: 'ar', en: 'en' },
  },
  reminders: { enabled: true, hoursBefore: 24 },
  events: [
    'appointment.reminder',
    'appointment.approved',
    'appointment.declined',
    'appointment.booked',
    'appointment.cancelled_by_clinic',
    'appointment.requested',
    'appointment.cancelled_by_patient',
  ],
  ready: { email: false, whatsapp: false },
});

const emptyLog: MessageLog = { items: [], total: 0, page: 1, limit: 20, pages: 0, last30Days: {}, maxAttempts: 5 };

function body(init: RequestInit) {
  return JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
}

describe('admin messages page', () => {
  it('saves Gmail settings without ever showing the password, then sends a test', async () => {
    let settings = baseSettings();
    const puts: Record<string, unknown>[] = [];
    const tests: Record<string, unknown>[] = [];
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings: clinic, messaging: settings.ready } };
      if (url.pathname === '/api/messaging/settings' && init.method === 'PUT') {
        const b = body(init);
        puts.push(b);
        const email = b.email as { enabled: boolean; gmailAddress: string; senderName: string; appPassword?: string };
        settings = {
          ...settings,
          email: { enabled: email.enabled, gmailAddress: email.gmailAddress, senderName: email.senderName, appPasswordSet: settings.email.appPasswordSet || Boolean(email.appPassword) },
        };
        return { status: 200, body: { settings } };
      }
      if (url.pathname === '/api/messaging/settings') {
        return { status: 200, body: { settings, suggestedTemplates: { fr: {}, ar: {}, en: {} }, patientEvents: [], appUrl: 'http://localhost:5173' } };
      }
      if (url.pathname === '/api/messaging/test') {
        tests.push(body(init));
        return { status: 400, body: { error: { code: 'EMAIL_AUTH_FAILED', details: { message: '535-5.7.8 Username and Password not accepted' } } } };
      }
      if (url.pathname === '/api/messaging/log') return { status: 200, body: emptyLog };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/messages');

    const card = (await screen.findByRole('heading', { name: 'E-mail (Gmail)' })).closest('div.rounded-2xl') as HTMLElement;
    expect(within(card).getByText('Désactivé')).toBeInTheDocument();
    // Each screen names itself in the browser tab.
    expect(document.title).toBe('Messages et rappels · Cabinet de kinésithérapie');
    expect(screen.getByText(/Aucun canal n'est activé/)).toBeInTheDocument();
    // Nothing to test until credentials are saved.
    expect(within(card).getByRole('button', { name: 'Envoyer' })).toBeDisabled();

    await userEvent.type(within(card).getByLabelText('Adresse Gmail'), 'cabinet@gmail.com');
    await userEvent.type(within(card).getByLabelText(/Mot de passe d'application/), 'abcd efgh ijkl mnop');
    await userEvent.click(within(card).getByLabelText(/^Envoyer les e-mails/));
    await userEvent.click(within(card).getByRole('button', { name: 'Enregistrer' }));

    expect(await within(card).findByText('Réglages enregistrés.')).toBeInTheDocument();
    expect(puts[0]).toEqual({ email: { enabled: true, gmailAddress: 'cabinet@gmail.com', senderName: '', appPassword: 'abcd efgh ijkl mnop' } });
    // The saved password is not shown again, only that one is saved.
    const password = within(card).getByLabelText(/Mot de passe d'application/);
    expect(password).toHaveValue('');
    expect(password).toHaveAttribute('placeholder', 'Laisser vide pour garder la valeur enregistrée');
    expect(within(card).getByText('Enregistré')).toBeInTheDocument();
    expect(within(card).getByText('Activé')).toBeInTheDocument();

    // The provider's own words help when Gmail refuses.
    const send = within(card).getByRole('button', { name: 'Envoyer' });
    expect(send).toBeEnabled();
    expect(within(card).getByLabelText('Adresse de test')).toHaveValue('hela@example.com');
    await userEvent.click(send);
    expect(await within(card).findByText(/Gmail a refusé la connexion/)).toBeInTheDocument();
    expect(within(card).getByText(/535-5.7.8/)).toBeInTheDocument();
    expect(tests[0]).toEqual({ channel: 'email', to: 'hela@example.com', language: 'fr' });
  });

  it('shows field errors from the server and keeps a saved token unless asked to remove it', async () => {
    const settings = baseSettings();
    settings.whatsapp = { ...settings.whatsapp, enabled: true, phoneNumberId: '123456789012345', accessTokenSet: true, templates: { 'appointment.reminder': 'rappel_seance' } };
    settings.ready.whatsapp = true;
    const puts: Record<string, unknown>[] = [];
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings: clinic, messaging: settings.ready } };
      if (url.pathname === '/api/messaging/settings' && init.method === 'PUT') {
        puts.push(body(init));
        if (puts.length === 1) {
          return { status: 400, body: { error: { code: 'VALIDATION_ERROR', details: [{ location: 'body', path: 'whatsapp.templates.appointment.approved', code: 'INVALID_TEMPLATE_NAME' }] } } };
        }
        return { status: 400, body: { error: { code: 'WHATSAPP_SETTINGS_INCOMPLETE' } } };
      }
      if (url.pathname === '/api/messaging/settings') {
        return {
          status: 200,
          body: {
            settings,
            suggestedTemplates: { fr: { 'appointment.approved': 'Bonjour {{patient_name}}, confirmé.' }, ar: {}, en: {} },
            patientEvents: [],
            appUrl: 'https://clinic.example.com',
          },
        };
      }
      if (url.pathname === '/api/messaging/log') return { status: 200, body: emptyLog };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/messages');

    const card = (await screen.findByRole('heading', { name: 'WhatsApp Business' })).closest('div.rounded-2xl') as HTMLElement;
    expect(screen.queryByText(/Aucun canal n'est activé/)).not.toBeInTheDocument();
    expect(screen.queryByText(/PUBLIC_APP_URL/)).not.toBeInTheDocument();
    expect(within(card).getByText(/Pas de modèle pour : Demande acceptée/)).toBeInTheDocument();

    // Names are typed the way WhatsApp Manager writes them.
    const approved = within(card).getByLabelText('Demande acceptée');
    await userEvent.type(approved, 'RDV Confirmé');
    expect(approved).toHaveValue('rdv_confirmé');
    await userEvent.click(within(card).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(card).findByText(/Minuscules, chiffres et _ uniquement/)).toBeInTheDocument();
    expect(puts[0]!.whatsapp).not.toHaveProperty('accessToken');

    await userEvent.clear(approved);
    await userEvent.click(within(card).getByRole('button', { name: 'Supprimer la valeur enregistrée' }));
    expect(within(card).getByText('Sera supprimé')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(card).findByText(/Pour activer WhatsApp, renseignez/)).toBeInTheDocument();
    expect((puts[1]!.whatsapp as { accessToken: unknown }).accessToken).toBeNull();

    // Suggested text to paste into WhatsApp Manager.
    await userEvent.click(within(card).getAllByText('Voir le texte proposé')[1]!);
    expect(within(card).getByText('Bonjour {{patient_name}}, confirmé.')).toBeInTheDocument();
  });

  it('sends reminders and events as one list, and retries a failed message', async () => {
    const settings = baseSettings();
    const puts: Record<string, unknown>[] = [];
    const retried: string[] = [];
    const log: MessageLog = {
      ...emptyLog,
      items: [
        {
          id: 'm1',
          channel: 'whatsapp',
          event: 'appointment.approved',
          to: '21698765432',
          status: 'failed',
          attempts: 5,
          lastError: '(#131026) Message undeliverable',
          subject: null,
          template: 'rdv_confirme',
          recipient: { id: 'p1', firstName: 'Amine', lastName: 'Ben Salah', role: 'client' },
          createdAt: '2026-12-15T08:00:00.000Z',
          sentAt: null,
          nextAttemptAt: null,
        },
      ],
      total: 1,
      pages: 1,
      last30Days: { sent: 12, failed: 1, queued: 2, sending: 1 },
    };
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings: clinic, messaging: settings.ready } };
      if (url.pathname === '/api/messaging/settings' && init.method === 'PUT') {
        puts.push(body(init));
        return { status: 200, body: { settings: { ...settings, ...(body(init) as object) } } };
      }
      if (url.pathname === '/api/messaging/settings') {
        return { status: 200, body: { settings, suggestedTemplates: { fr: {}, ar: {}, en: {} }, patientEvents: [], appUrl: 'http://localhost:5173' } };
      }
      if (url.pathname === '/api/messaging/log/m1/retry') {
        retried.push('m1');
        return { status: 200, body: { ok: true } };
      }
      if (url.pathname === '/api/messaging/log') return { status: 200, body: log };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/messages');

    const card = (await screen.findByRole('heading', { name: 'Rappels et messages envoyés' })).closest('div.rounded-2xl') as HTMLElement;
    await userEvent.selectOptions(within(card).getByLabelText('Envoyer le rappel'), '48');
    await userEvent.click(within(card).getByLabelText(/^Annulation par un patient/));
    await userEvent.click(within(card).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.reminders).toEqual({ enabled: true, hoursBefore: 48 });
    expect(puts[0]!.events).toEqual(['appointment.reminder', 'appointment.approved', 'appointment.declined', 'appointment.booked', 'appointment.cancelled_by_clinic', 'appointment.requested']);

    // Switching reminders off also takes them out of the event list.
    await userEvent.click(within(card).getByLabelText(/^Rappeler chaque séance/));
    await userEvent.click(within(card).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]!.events).not.toContain('appointment.reminder');

    const history = (await screen.findByRole('heading', { name: "Historique d'envoi" })).closest('div.rounded-2xl') as HTMLElement;
    expect(within(history).getByText('12')).toBeInTheDocument();
    expect(within(history).getByText('3')).toBeInTheDocument();
    expect(within(history).getByRole('link', { name: 'Amine Ben Salah' })).toHaveAttribute('href', '/app/clients/p1');
    expect(within(history).getByText('+21698765432')).toBeInTheDocument();
    expect(within(history).getByText('5 tentatives sur 5')).toBeInTheDocument();
    await userEvent.click(within(history).getByRole('button', { name: 'Renvoyer' }));
    await waitFor(() => expect(retried).toEqual(['m1']));
  });

  it('is only for the admin', async () => {
    const staff = makeUser({ id: 's1', role: 'staff', firstName: 'Sonia', lastName: 'Trabelsi', permissions: ['appointments.read'] });
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: staff } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings: clinic } };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/messages');
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Messages et rappels');
    expect(screen.queryByRole('link', { name: 'Messages et rappels' })).not.toBeInTheDocument();
  });
});

describe('account: messages outside the app', () => {
  it('offers only the channels the clinic has switched on', async () => {
    const patches: Record<string, unknown>[] = [];
    let me = makeUser({ email: 'amine@example.com' });
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me' && init.method === 'PATCH') {
        const b = body(init) as { notificationSettings: object };
        patches.push(b);
        me = { ...me, notificationSettings: { sound: true, desktop: false, mutedTypes: [], ...me.notificationSettings, ...b.notificationSettings } };
        return { status: 200, body: { user: me } };
      }
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: me } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings: clinic, messaging: { email: false, whatsapp: true } } };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/account');
    const whatsapp = await screen.findByLabelText(/^Sur WhatsApp/);
    expect(whatsapp).toBeChecked();
    expect(screen.queryByLabelText(/^Par e-mail/)).not.toBeInTheDocument();
    await userEvent.click(whatsapp);
    await waitFor(() => expect(patches).toEqual([{ notificationSettings: { whatsapp: false } }]));
    expect(await screen.findByLabelText(/^Sur WhatsApp/)).not.toBeChecked();
  });
});
