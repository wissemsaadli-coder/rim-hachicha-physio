import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import fr from '../i18n/locales/fr.json';
import type { Appointment, Slot } from '../lib/types';
import { makeUser, mockApi, renderApp } from './utils';

const TZ = 'Africa/Tunis';
const settings = {
  timezone: TZ,
  sessionDurationMinutes: 60,
  defaultCapacity: 3,
  bookingWindowDays: 60,
  minBookingNoticeHours: 2,
  minCancelNoticeHours: 24,
  maxPendingRequestsPerPatient: 3,
};

function slotOn(daysAhead: number, time: string, capacity: number, booked: number, mine?: Slot['mine']): Slot {
  const start = DateTime.now().setZone(TZ).plus({ days: daysAhead }).set({ hour: Number(time.slice(0, 2)), minute: 0, second: 0, millisecond: 0 });
  return {
    start: start.toUTC().toISO()!,
    end: start.plus({ hours: 1 }).toUTC().toISO()!,
    date: start.toISODate()!,
    time,
    capacity,
    booked,
    available: capacity - booked,
    ...(mine ? { mine } : {}),
  };
}

// Pick a day later this week when possible so the slots show on the first page.
const daysLeftInWeek = 7 - DateTime.now().setZone(TZ).weekday;
const ahead = daysLeftInWeek >= 1 ? 1 : 0;

describe('patient booking', () => {
  it('shows free, full and own slots, and sends a request for a free one', async () => {
    const free = slotOn(ahead, '14:00', 3, 1);
    const full = slotOn(ahead, '16:00', 2, 2);
    let posted: unknown;
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser() } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/schedule/slots') return { status: 200, body: { timezone: TZ, slots: [free, full] } };
      if (url.pathname === '/api/appointments/requests' && init.method === 'POST') {
        posted = JSON.parse(String(init.body));
        return { status: 201, body: { appointment: { id: 'a1', status: 'requested' } } };
      }
      return undefined;
    });

    renderApp('/app/book');
    const user = userEvent.setup();
    const freeBtn = await screen.findByRole('button', { name: /14:00,\s*2 places/ }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: /16:00,\s*Complet/ })).toBeDisabled();

    await user.click(freeBtn);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Message pour le cabinet/), 'Rééducation LCA');
    await user.click(within(dialog).getByRole('button', { name: fr.booking.send }));

    expect(await screen.findByText(/a été envoyée/)).toBeInTheDocument();
    expect(posted).toEqual({ start: free.start, note: 'Rééducation LCA' });
  });

  it('explains a slot that just filled up', async () => {
    const free = slotOn(ahead, '14:00', 3, 2);
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser() } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/schedule/slots') return { status: 200, body: { timezone: TZ, slots: [free] } };
      if (url.pathname === '/api/appointments/requests' && init.method === 'POST') return { status: 409, body: { error: { code: 'SLOT_FULL' } } };
      return undefined;
    });
    renderApp('/app/book');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /14:00/ }, { timeout: 5000 }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: fr.booking.send }));
    expect(await screen.findByText(fr.errors.SLOT_FULL)).toBeInTheDocument();
  });
});

describe('staff agenda', () => {
  it('lists pending requests with names and approves one', async () => {
    const slot = slotOn(ahead, '14:00', 3, 1);
    const pending: Appointment = {
      id: 'r1',
      patient: { id: 'p1', firstName: 'Yasmine', lastName: 'Gharbi', phone: '+21655000111' },
      start: slot.start,
      end: slot.end,
      status: 'requested',
      source: 'patient_request',
      patientNote: 'Entorse cheville',
      createdAt: new Date().toISOString(),
    };
    let approved = false;
    const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Hela', permissions: ['appointments.read', 'appointments.write', 'schedule.read', 'patients.read'] });
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/schedule/slots') return { status: 200, body: { timezone: TZ, slots: [slot] } };
      if (url.pathname === '/api/appointments/pending') return { status: 200, body: { items: approved ? [] : [pending] } };
      if (url.pathname === '/api/appointments') return { status: 200, body: { items: [{ ...pending, status: approved ? 'confirmed' : 'requested' }] } };
      if (url.pathname === '/api/appointments/r1/approve' && init.method === 'POST') {
        approved = true;
        return { status: 200, body: { appointment: { ...pending, status: 'confirmed' } } };
      }
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: [], unread: 0 } };
      return undefined;
    });

    renderApp('/app/agenda');
    const user = userEvent.setup();
    expect(await screen.findByText('1 demande à traiter', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('« Entorse cheville »')).toBeInTheDocument();
    // The name also appears inside the week grid.
    expect(screen.getAllByText('Yasmine Gharbi').length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: fr.agenda.approve }));
    expect(approved).toBe(true);
    expect(await screen.findByText('1/3')).toBeInTheDocument();
    await screen.findByRole('heading', { name: fr.agenda.title });
  });

  it('keeps the agenda away from patients', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser() } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/appointments/mine') return { status: 200, body: { items: [] } };
      if (url.pathname === '/api/notifications') return { status: 200, body: { items: [], unread: 0 } };
      return undefined;
    });
    renderApp('/app/agenda');
    expect(await screen.findByText(fr.dashboard.nextAppointment, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
