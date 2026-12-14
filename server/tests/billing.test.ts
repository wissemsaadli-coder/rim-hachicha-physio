import { describe, expect, it } from 'vitest';
import { TreatmentSession } from '../src/models/TreatmentSession.js';
import { signedIn } from './helpers.js';

async function setup() {
  const admin = await signedIn({ role: 'admin' });
  const patient = await signedIn({ role: 'client' });
  return { admin, patient, pid: String(patient.user._id) };
}

async function recordSession(agent: Awaited<ReturnType<typeof signedIn>>['agent'], patientId: string, date: string) {
  const res = await agent.post('/api/treatment/sessions').send({ patientId, date, durationMinutes: 60 });
  return res.body.session.id as string;
}

const item = (extra: Record<string, unknown> = {}) => ({ description: 'Séance de kinésithérapie', quantity: 1, unitPrice: 35000, ...extra });

describe('clinic billing settings', () => {
  it('stores the default price and practice details (billing.write only)', async () => {
    const { admin } = await setup();
    const staff = await signedIn({ role: 'staff', permissions: ['billing.read', 'schedule.write'] });
    expect((await staff.agent.put('/api/settings/clinic').send({ defaultSessionPrice: 1 })).status).toBe(403);
    const res = await admin.agent.put('/api/settings/clinic').send({
      defaultSessionPrice: 35000,
      clinicAddress: 'Avenue Habib Bourguiba, Sfax',
      clinicEmail: '',
      taxId: '1234567/A/M/000',
    });
    expect(res.status).toBe(200);
    expect(res.body.settings).toMatchObject({ defaultSessionPrice: 35000, taxId: '1234567/A/M/000' });
    expect((await admin.agent.put('/api/settings/clinic').send({ defaultSessionPrice: 12.5 })).status).toBe(400);
    expect((await admin.agent.put('/api/settings/clinic').send({ clinicEmail: 'nope' })).status).toBe(400);
  });
});

describe('invoices', () => {
  it('numbers bills per year and derives totals in millimes', async () => {
    const { admin, pid } = await setup();
    const a = await admin.agent.post('/api/invoices').send({
      patientId: pid,
      issueDate: '2027-01-05',
      items: [item({ quantity: 2 }), item({ description: 'Bilan', unitPrice: 40500 })],
      // Client-supplied totals are not accepted.
    });
    expect(a.status).toBe(201);
    expect(a.body.invoice).toMatchObject({ number: '2027-0001', total: 110500, paid: 0, balance: 110500, status: 'unpaid', currency: 'TND' });
    const b = await admin.agent.post('/api/invoices').send({ patientId: pid, issueDate: '2027-02-01', items: [item()] });
    expect(b.body.invoice.number).toBe('2027-0002');
    const c = await admin.agent.post('/api/invoices').send({ patientId: pid, issueDate: '2026-12-31', items: [item()] });
    expect(c.body.invoice.number).toBe('2026-0001');
    const forged = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item()], total: 1 });
    expect(forged.status).toBe(400);
  });

  it('validates items', async () => {
    const { admin, pid } = await setup();
    expect((await admin.agent.post('/api/invoices').send({ patientId: pid, items: [] })).status).toBe(400);
    expect((await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ unitPrice: -1 })] })).status).toBe(400);
    expect((await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ unitPrice: 35.5 })] })).status).toBe(400);
    expect((await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ quantity: 0 })] })).status).toBe(400);
  });

  it('bills sessions once and frees them when the bill is cancelled', async () => {
    const { admin, pid } = await setup();
    const s1 = await recordSession(admin.agent, pid, '2026-12-01T09:00:00Z');
    const s2 = await recordSession(admin.agent, pid, '2026-12-03T09:00:00Z');
    await admin.agent.put('/api/settings/clinic').send({ defaultSessionPrice: 35000 });

    const unbilled = await admin.agent.get(`/api/invoices/unbilled-sessions?patientId=${pid}`);
    expect(unbilled.body.items).toHaveLength(2);
    expect(unbilled.body.defaultSessionPrice).toBe(35000);

    const inv = await admin.agent.post('/api/invoices').send({
      patientId: pid,
      items: [item({ sessionId: s1 }), item({ sessionId: s2 })],
    });
    expect(inv.status).toBe(201);
    expect((await admin.agent.get(`/api/invoices/unbilled-sessions?patientId=${pid}`)).body.items).toHaveLength(0);

    const twice = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ sessionId: s1 })] });
    expect(twice.body.error.code).toBe('SESSION_INVOICED');
    const dup = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ sessionId: s1 }), item({ sessionId: s1 })] });
    expect(dup.body.error.code).toBe('SESSION_LISTED_TWICE');
    expect((await admin.agent.delete(`/api/treatment/sessions/${s1}`)).body.error.code).toBe('SESSION_INVOICED');

    // Removing a session from the bill frees it.
    const edited = await admin.agent.patch(`/api/invoices/${inv.body.invoice.id}`).send({ items: [item({ sessionId: s1 })] });
    expect(edited.body.invoice.total).toBe(35000);
    expect((await TreatmentSession.findById(s2))!.invoice).toBeUndefined();

    const cancelled = await admin.agent.post(`/api/invoices/${inv.body.invoice.id}/cancel`).send({ reason: 'Erreur de saisie' });
    expect(cancelled.body.invoice.status).toBe('cancelled');
    expect((await TreatmentSession.findById(s1))!.invoice).toBeUndefined();
    expect((await admin.agent.post(`/api/invoices/${inv.body.invoice.id}/payments`).send({ amount: 1000, method: 'cash' })).body.error.code).toBe('INVOICE_CANCELLED');
  });

  it("refuses another patient's session", async () => {
    const { admin, pid } = await setup();
    const other = await signedIn({ role: 'client' });
    const s = await recordSession(admin.agent, String(other.user._id), '2026-12-01T09:00:00Z');
    const res = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ sessionId: s })] });
    expect(res.body.error.code).toBe('SESSION_NOT_FOUND');
  });

  it('only one of two simultaneous bills gets a session', async () => {
    const { admin, pid } = await setup();
    const s = await recordSession(admin.agent, pid, '2026-12-01T09:00:00Z');
    const results = await Promise.all(
      [1, 2, 3].map(() => admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ sessionId: s })] })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'SESSION_INVOICED')).toBe(true);
  });

  it('records partial and full payments, refusing overpayment', async () => {
    const { admin, pid } = await setup();
    const { body } = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ quantity: 2 })] });
    const id = body.invoice.id;
    const p1 = await admin.agent.post(`/api/invoices/${id}/payments`).send({ amount: 30000, method: 'cash' });
    expect(p1.body.invoice).toMatchObject({ paid: 30000, balance: 40000, status: 'partially_paid' });
    const over = await admin.agent.post(`/api/invoices/${id}/payments`).send({ amount: 40001, method: 'card' });
    expect(over.body.error).toMatchObject({ code: 'PAYMENT_EXCEEDS_BALANCE', details: { balance: 40000 } });
    const p2 = await admin.agent.post(`/api/invoices/${id}/payments`).send({ amount: 40000, method: 'cheque', reference: 'CHQ 0042' });
    expect(p2.body.invoice).toMatchObject({ paid: 70000, balance: 0, status: 'paid' });

    expect((await admin.agent.patch(`/api/invoices/${id}`).send({ items: [item()] })).body.error.code).toBe('INVOICE_HAS_PAYMENTS');
    expect((await admin.agent.post(`/api/invoices/${id}/cancel`).send({})).body.error.code).toBe('INVOICE_HAS_PAYMENTS');
    expect((await admin.agent.patch(`/api/invoices/${id}`).send({ notes: 'Merci' })).body.invoice.notes).toBe('Merci');

    const removed = await admin.agent.delete(`/api/invoices/${id}/payments/${p2.body.invoice.payments[1].id}`);
    expect(removed.body.invoice).toMatchObject({ paid: 30000, status: 'partially_paid' });
    expect((await admin.agent.post(`/api/invoices/${id}/payments`).send({ amount: 1000, method: 'bitcoin' })).status).toBe(400);
  });

  it('lists bills with filters and totals that ignore cancelled ones', async () => {
    const { admin, pid } = await setup();
    const other = await signedIn({ role: 'client' });
    const a = await admin.agent.post('/api/invoices').send({ patientId: pid, issueDate: '2026-12-01', items: [item()] });
    await admin.agent.post(`/api/invoices/${a.body.invoice.id}/payments`).send({ amount: 35000, method: 'cash' });
    await admin.agent.post('/api/invoices').send({ patientId: String(other.user._id), issueDate: '2026-12-10', items: [item({ unitPrice: 50000 })] });
    const c = await admin.agent.post('/api/invoices').send({ patientId: pid, issueDate: '2026-12-11', items: [item()] });
    await admin.agent.post(`/api/invoices/${c.body.invoice.id}/cancel`).send({});

    const all = await admin.agent.get('/api/invoices');
    expect(all.body.total).toBe(3);
    expect(all.body.totals).toEqual({ invoiced: 85000, paid: 35000, balance: 50000 });
    expect(all.body.items[0].patient.firstName).toBeDefined();

    expect((await admin.agent.get(`/api/invoices?patientId=${pid}`)).body.total).toBe(2);
    expect((await admin.agent.get('/api/invoices?status=unpaid')).body.totals.balance).toBe(50000);
    expect((await admin.agent.get('/api/invoices?from=2026-12-05&to=2026-12-10')).body.total).toBe(1);
  });

  it('follows permissions', async () => {
    const { admin, patient, pid } = await setup();
    const reader = await signedIn({ role: 'staff', permissions: ['billing.read'] });
    const { body } = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item()] });
    expect((await reader.agent.get('/api/invoices')).status).toBe(200);
    expect((await reader.agent.get(`/api/invoices/${body.invoice.id}`)).status).toBe(200);
    expect((await reader.agent.post('/api/invoices').send({ patientId: pid, items: [item()] })).status).toBe(403);
    expect((await reader.agent.post(`/api/invoices/${body.invoice.id}/payments`).send({ amount: 1, method: 'cash' })).status).toBe(403);
    expect((await patient.agent.get('/api/invoices')).status).toBe(403);
    expect((await patient.agent.get(`/api/invoices/${body.invoice.id}`)).status).toBe(403);
  });
});

describe('patient bills', () => {
  it('shows only their own, non-cancelled bills with the balance due', async () => {
    const { admin, patient, pid } = await setup();
    const other = await signedIn({ role: 'client' });
    await admin.agent.put('/api/settings/clinic').send({ clinicAddress: 'Sfax' });
    const mine = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item({ quantity: 3 })] });
    await admin.agent.post(`/api/invoices/${mine.body.invoice.id}/payments`).send({ amount: 35000, method: 'cash' });
    const cancelled = await admin.agent.post('/api/invoices').send({ patientId: pid, items: [item()] });
    await admin.agent.post(`/api/invoices/${cancelled.body.invoice.id}/cancel`).send({});
    const theirs = await admin.agent.post('/api/invoices').send({ patientId: String(other.user._id), items: [item()] });

    const list = await patient.agent.get('/api/invoices/me');
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.balance).toBe(70000);
    expect(list.body.items[0].createdBy).toBeUndefined();
    expect(list.body.items[0].payments[0].recordedBy).toBeUndefined();

    const one = await patient.agent.get(`/api/invoices/me/${mine.body.invoice.id}`);
    expect(one.body.issuer).toMatchObject({ name: 'Cabinet de kinésithérapie Rim Hachicha', address: 'Sfax' });
    expect(one.body.patient.passwordHash).toBeUndefined();
    expect((await patient.agent.get(`/api/invoices/me/${theirs.body.invoice.id}`)).status).toBe(404);
    expect((await admin.agent.get('/api/invoices/me')).status).toBe(403);
  });
});
