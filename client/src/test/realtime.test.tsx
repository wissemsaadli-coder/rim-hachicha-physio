import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import fr from '../i18n/locales/fr.json';
import * as sound from '../lib/sound';
import type { AppNotification } from '../lib/types';
import { latestSocket } from './fakeSocket';
import { makeUser, mockApi, renderApp } from './utils';

const settings = { timezone: 'Africa/Tunis', sessionDurationMinutes: 60, defaultCapacity: 3, bookingWindowDays: 60 };
const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Rim', lastName: 'Hachicha', email: 'rim@example.com', permissions: ['appointments.read', 'appointments.write'] });

const request: AppNotification = {
  id: 'n1',
  type: 'appointment.requested',
  data: { patientName: 'Nour Khelifi', start: '2026-12-21T07:00:00.000Z' },
  createdAt: '2026-12-15T09:00:00.000Z',
};

describe('live updates', () => {
  it('pops up, plays the sound and refreshes the bell when a notification arrives', async () => {
    const chime = vi.spyOn(sound, 'playChime').mockImplementation(() => {});
    let unread = 0;
    const api = mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: { ...admin, notificationSettings: { sound: true, desktop: false, mutedTypes: [] } } } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: unread ? [request] : [], unread } };
      return { status: 200, body: {} };
    });
    renderApp('/app/account');
    expect(await screen.findByText(fr.notifications.settings.live, {}, { timeout: 5000 })).toBeInTheDocument();
    const notificationCalls = () => api.mock.calls.filter(([u]) => String(u).includes('/api/notifications')).length;
    const before = notificationCalls();

    unread = 1;
    latestSocket().serverEmit('notification:new', { notification: request });
    expect(await screen.findByText(/Nour Khelifi a demandé un rendez-vous le lundi 21 décembre à 08:00/)).toBeInTheDocument();
    expect(chime).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(notificationCalls()).toBeGreaterThan(before));
    expect((await screen.findAllByRole('button', { name: 'Notifications (1 non lue)' })).length).toBeGreaterThan(0);
  });

  it('stays quiet when the person turned the sound off', async () => {
    const chime = vi.spyOn(sound, 'playChime').mockImplementation(() => {});
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: { ...admin, notificationSettings: { sound: false, desktop: false, mutedTypes: [] } } } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: [], unread: 0 } };
      return { status: 200, body: {} };
    });
    renderApp('/app/account');
    await screen.findByText(fr.notifications.settings.live, {}, { timeout: 5000 });
    latestSocket().serverEmit('notification:new', { notification: request });
    expect(await screen.findByText(/Nour Khelifi a demandé/)).toBeInTheDocument();
    expect(chime).not.toHaveBeenCalled();
  });

  it('saves notification choices and lists only the kinds the person can get', async () => {
    let saved: unknown = null;
    let current = { sound: true, desktop: false, mutedTypes: [] as string[] };
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me' && init.method === 'PATCH') {
        saved = JSON.parse(String(init.body));
        current = { ...current, ...(saved as { notificationSettings: typeof current }).notificationSettings };
        return { status: 200, body: { user: { ...admin, notificationSettings: current } } };
      }
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: { ...admin, notificationSettings: current } } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: [], unread: 0 } };
      return { status: 200, body: {} };
    });
    renderApp('/app/account');
    const requests = await screen.findByRole('checkbox', { name: fr.notifications.settings.types['appointment.requested'] }, { timeout: 5000 });
    expect(screen.queryByRole('checkbox', { name: fr.notifications.settings.types['appointment.approved'] })).not.toBeInTheDocument();
    expect(requests).toBeChecked();
    await userEvent.click(requests);
    await waitFor(() => expect(saved).toEqual({ notificationSettings: { mutedTypes: ['appointment.requested'] } }));
    await waitFor(() => expect(requests).not.toBeChecked());

    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(fr.notifications.settings.sound) }));
    await waitFor(() => expect(saved).toEqual({ notificationSettings: { sound: false } }));
    // jsdom has no system notifications: the option says so and cannot be ticked.
    expect(screen.getByRole('checkbox', { name: new RegExp(fr.notifications.settings.desktop) })).toBeDisabled();
  });

  it('refreshes the screens an event concerns', async () => {
    let pendingCalls = 0;
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: [], unread: 0 } };
      if (url.pathname === '/api/appointments/pending') {
        pendingCalls++;
        return { status: 200, body: { items: [] } };
      }
      if (url.pathname === '/api/appointments') return { status: 200, body: { items: [] } };
      if (url.pathname === '/api/schedule/slots') return { status: 200, body: { timezone: 'Africa/Tunis', slots: [] } };
      return { status: 200, body: {} };
    });
    renderApp('/app/agenda');
    await waitFor(() => expect(pendingCalls).toBe(1), { timeout: 5000 });
    latestSocket().serverEmit('appointments:changed', { patientId: 'u9' });
    await waitFor(() => expect(pendingCalls).toBe(2));
    latestSocket().serverEmit('invoices:changed', { patientId: 'u9' });
    await new Promise((r) => setTimeout(r, 50));
    expect(pendingCalls).toBe(2);
  });
});
