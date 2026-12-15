import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { niceMax } from '../features/stats/chartUtils';
import type { OverviewStats } from '../features/stats/api';
import { latestSocket } from './fakeSocket';
import { makeUser, mockApi, renderApp } from './utils';

const settings = { timezone: 'Africa/Tunis', sessionDurationMinutes: 60, defaultCapacity: 3, bookingWindowDays: 60 };
const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Rim', lastName: 'Hachicha', email: 'rim@example.com', permissions: ['audit.read', 'billing.read', 'patients.read'] });

const stats = (extra: Partial<OverviewStats> = {}): OverviewStats => ({
  timezone: 'Africa/Tunis',
  generatedAt: '2026-12-15T09:00:00.000+01:00',
  months: ['2026-10', '2026-11', '2026-12'],
  appointments: {
    today: [{ id: 'ap1', start: '2026-12-15T13:00:00.000Z', end: '2026-12-15T14:00:00.000Z', status: 'confirmed', patient: { id: 'p1', firstName: 'Amira', lastName: 'Ben Ali' } }],
    pendingRequests: 2,
    thisWeek: { from: '2026-12-14', to: '2026-12-20', capacity: 20, booked: 15, slots: 7 },
    nextWeek: { from: '2026-12-21', to: '2026-12-27', capacity: 20, booked: 2, slots: 7 },
    monthly: { completed: [10, 20, 5], noShow: [0, 1, 0], cancelled: [1, 0, 0] },
  },
  billing: {
    monthly: { billed: [100000, 250000, 35000], received: [100000, 200000, 0] },
    outstanding: { amount: 85000, count: 2 },
    overdue: { amount: 50000, count: 1 },
    topDebtors: [{ patient: { id: 'p2', firstName: 'Karim', lastName: 'Saidi' }, balance: 50000, invoices: 1 }],
    unbilledSessions: 3,
  },
  patients: { active: 12, monthlyNew: [2, 3, 1] },
  treatment: {
    activePlans: 4,
    monthlySessions: [10, 20, 5],
    monthlyPainDrop: [1.5, null, 2],
    byInjury: [
      { injuryKey: null, title: null, plans: 3 },
      { injuryKey: 'lca', title: { fr: 'Ligament croisé antérieur (LCA)' }, plans: 1 },
    ],
  },
  ...extra,
});

describe('niceMax', () => {
  it('rounds the scale up to readable steps', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(18)).toBe(20);
    expect(niceMax(2375000)).toBe(2500000);
  });
});

describe('clinic dashboard', () => {
  it('shows today, the money owed and charts with a table view', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/stats/overview') return { status: 200, body: stats() };
      if (url.pathname === '/api/users') return { status: 200, body: { items: [], total: 2, page: 1, limit: 1, pages: 2 } };
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app');
    expect(await screen.findByRole('link', { name: 'Amira Ben Ali' })).toHaveAttribute('href', '/app/clients/p1');
    expect(screen.getByText(/dont 50,000\sDT en retard/)).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Remplissage cette semaine' })).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText(/Taux d'absence sur la période : 3\s?%/)).toBeInTheDocument();

    // Conditions without a page come last.
    const conditions = screen.getByText('Pathologies suivies').closest('div.rounded-2xl') as HTMLElement;
    const names = within(conditions).getAllByRole('listitem').map((li) => li.textContent);
    expect(names[0]).toMatch(/^Ligament croisé/);
    expect(names[1]).toMatch(/^Autres/);

    // Each bar group is reachable by keyboard and says its values.
    const revenue = screen.getByRole('group', { name: "Chiffre d'affaires" });
    expect(within(revenue).getByLabelText(/novembre 2026 : Facturé 250,000\sDT, Encaissé 200,000\sDT/)).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: 'Voir les chiffres' })[0]!);
    const table = await screen.findByRole('table', { name: "Chiffre d'affaires" });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
  });

  it('only shows what the staff member may see, and refreshes live', async () => {
    const sonia = makeUser({ id: 's1', role: 'staff', firstName: 'Sonia', lastName: 'Trabelsi', email: 's@example.com', permissions: ['billing.read'] });
    let calls = 0;
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: sonia } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/stats/overview') {
        calls++;
        const { billing } = stats();
        return { status: 200, body: { ...stats(), appointments: undefined, patients: undefined, treatment: undefined, billing } };
      }
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app');
    expect(await screen.findByText("Chiffre d'affaires")).toBeInTheDocument();
    expect(screen.queryByText("Aujourd'hui")).not.toBeInTheDocument();
    expect(screen.queryByText('Membres de l\'équipe')).not.toBeInTheDocument();
    const before = calls;
    latestSocket().serverEmit('invoices:changed', {});
    await screen.findByText("Chiffre d'affaires");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBeGreaterThan(before);
  });
});

describe('activity log', () => {
  it('describes entries in plain words and filters by type', async () => {
    const requests: string[] = [];
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/audit/actors') return { status: 200, body: { items: [{ id: 'a1', firstName: 'Rim', lastName: 'Hachicha', role: 'admin' }] } };
      if (url.pathname === '/api/audit') {
        requests.push(url.search);
        return {
          status: 200,
          body: {
            items: [
              {
                id: 'l1',
                action: 'invoice.payment_added',
                createdAt: '2026-12-15T09:30:00.000Z',
                actor: { id: 'a1', firstName: 'Rim', lastName: 'Hachicha', role: 'admin' },
                patient: { id: 'p1', firstName: 'Amira', lastName: 'Ben Ali', role: 'client' },
                targetType: 'Invoice',
                targetId: 'inv1',
                metadata: { amount: 35000, method: 'cash' },
                ip: '127.0.0.1',
              },
              {
                id: 'l2',
                action: 'auth.account_locked',
                createdAt: '2026-12-14T20:00:00.000Z',
                actor: { id: 'p1', firstName: 'Amira', lastName: 'Ben Ali', role: 'client' },
                patient: { id: 'p1', firstName: 'Amira', lastName: 'Ben Ali', role: 'client' },
                targetType: 'User',
                targetId: 'p1',
                metadata: {},
                ip: '197.1.2.3',
              },
            ],
            total: 2,
            page: 1,
            limit: 50,
            pages: 1,
          },
        };
      }
      return { status: 200, body: { items: [], unread: 0 } };
    });
    renderApp('/app/activity');
    expect(await screen.findByRole('link', { name: /Paiement de 35,000\sDT enregistré/ })).toHaveAttribute('href', '/app/billing/inv1');
    expect(screen.getByText('15 déc. 2026 · 10:30')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Amira Ben Ali' })).toHaveAttribute('href', '/app/clients/p1');
    expect(screen.getByText("Compte bloqué après trop d'essais")).toBeInTheDocument();
    expect(screen.getByText('Sécurité')).toBeInTheDocument();
    expect(screen.getByText('IP 197.1.2.3')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Type'), 'billing');
    await screen.findByRole('button', { name: 'Effacer les filtres' });
    expect(requests.at(-1)).toContain('category=billing');
  });
});
