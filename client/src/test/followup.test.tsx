import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import fr from '../i18n/locales/fr.json';
import { formatMoney, parseMoney } from '../lib/money';
import type { Invoice, TreatmentPlan, TreatmentSession } from '../lib/types';
import { makeUser, mockApi, renderApp } from './utils';

const settings = { timezone: 'Africa/Tunis', sessionDurationMinutes: 60, defaultCapacity: 3, defaultSessionPrice: 35000, clinicName: 'Cabinet Rim Hachicha' };

const plan: TreatmentPlan = {
  id: 'p1',
  patient: 'u1',
  title: 'Rééducation LCA genou droit',
  status: 'active',
  startDate: '2026-11-27T00:00:00.000Z',
  plannedSessions: 20,
  sessionsDone: 5,
  phases: [
    { id: 'ph1', title: 'Phase 1 : protection', status: 'done' },
    { id: 'ph2', title: 'Phase 2 : amplitudes', status: 'in_progress' },
  ],
  nextStep: 'Travail de l’extension complète',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const session: TreatmentSession = {
  id: 's1',
  patient: 'u1',
  plan: 'p1',
  date: '2026-12-11T13:00:00.000Z',
  durationMinutes: 60,
  summary: 'Mobilisation passive',
  homeExercises: 'Quadriceps 3 × 10',
  painBefore: 4,
  painAfter: 2,
};

const invoice: Invoice = {
  id: 'i1',
  number: '2026-0002',
  patient: 'u1',
  issueDate: '2026-12-04T00:00:00.000Z',
  currency: 'TND',
  items: [{ id: 'it1', description: 'Séance de kinésithérapie', quantity: 2, unitPrice: 35000 }],
  payments: [{ id: 'pay1', amount: 20000, date: '2026-12-04T00:00:00.000Z', method: 'cheque', reference: 'CHQ 42' }],
  total: 70000,
  paid: 20000,
  balance: 50000,
  status: 'partially_paid',
  createdAt: '2026-12-04T00:00:00.000Z',
};

describe('money', () => {
  it('parses dinar amounts into millimes and formats them with 3 decimals', () => {
    expect(parseMoney('35')).toBe(35000);
    expect(parseMoney('35,5')).toBe(35500);
    expect(parseMoney('35.250')).toBe(35250);
    expect(parseMoney('1 250,000 DT')).toBe(1250000);
    expect(parseMoney('35.2501')).toBeNull();
    expect(parseMoney('-3')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(formatMoney(35500, 'fr').replace(/\s/g, ' ')).toBe('35,500 DT');
  });
});

describe('patient follow-up', () => {
  it('shows the process, next step and sessions', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser() } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/treatment/me') return { status: 200, body: { plans: [plan], sessions: [session] } };
      return undefined;
    });
    renderApp('/app/treatment');
    expect(await screen.findByRole('heading', { name: 'Rééducation LCA genou droit' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Travail de l’extension complète')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '5');
    expect(screen.getByText('5 séances sur 20')).toBeInTheDocument();
    expect(screen.getByText('Quadriceps 3 × 10')).toBeInTheDocument();
    expect(screen.getByText(/Vendredi 11 décembre à 14:00/i)).toBeInTheDocument();
  });

  it('shows bills and the amount left to pay', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: makeUser() } };
      if (url.pathname === '/api/invoices/me') return { status: 200, body: { items: [invoice], balance: 50000 } };
      return undefined;
    });
    renderApp('/app/bills');
    expect(await screen.findByText('2026-0002', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(fr.billing.status.partially_paid)).toBeInTheDocument();
    expect(screen.getAllByText(/50,000\sDT/).length).toBeGreaterThan(0);
  });

  it('keeps billing pages away from patients', async () => {
    mockApi((url) => (url.pathname === '/api/auth/me' ? { status: 200, body: { user: makeUser() } } : undefined));
    renderApp('/app/billing');
    expect(await screen.findByText(fr.dashboard.clientIntro, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('billing for the team', () => {
  const admin = makeUser({ id: 'a1', role: 'admin', firstName: 'Rim', lastName: 'Hachicha', permissions: ['billing.read', 'billing.write', 'patients.read'] });

  it('records a payment and refuses more than what is left', async () => {
    let posted: unknown;
    mockApi((url, init) => {
      if (url.pathname === '/api/auth/me') return { status: 200, body: { user: admin } };
      if (url.pathname === '/api/settings') return { status: 200, body: { settings } };
      if (url.pathname === '/api/invoices/i1' && init.method === 'GET')
        return {
          status: 200,
          body: { invoice: { ...invoice, patient: { id: 'u1', firstName: 'Amine', lastName: 'Ben Salah' } }, issuer: { name: 'Cabinet Rim Hachicha' } },
        };
      if (url.pathname === '/api/invoices/i1/payments' && init.method === 'POST') {
        posted = JSON.parse(String(init.body));
        return { status: 201, body: { invoice } };
      }
      return undefined;
    });
    renderApp('/app/billing/i1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: fr.billing.recordPayment }, { timeout: 5000 }));
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText(fr.billing.amountTnd);
    expect(amount).toHaveValue('50');

    await user.clear(amount);
    await user.type(amount, '60');
    await user.click(within(dialog).getByRole('button', { name: fr.common.save }));
    expect(within(dialog).getByText(fr.validation.AMOUNT_OVER_BALANCE)).toBeInTheDocument();
    expect(posted).toBeUndefined();

    await user.clear(amount);
    await user.type(amount, '25,5');
    await user.click(within(dialog).getByRole('button', { name: fr.common.save }));
    await screen.findByRole('button', { name: fr.billing.recordPayment });
    expect(posted).toEqual({ amount: 25500, method: 'cash' });
  });
});
