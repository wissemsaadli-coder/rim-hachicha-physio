import { describe, expect, it } from 'vitest';
import { Appointment, type AppointmentStatus } from '../src/models/Appointment.js';
import { signedIn } from './helpers.js';

async function setup() {
  const admin = await signedIn({ role: 'admin' });
  const patient = await signedIn({ role: 'client' });
  return { admin, patient };
}

const planBody = (patientId: string, extra: Record<string, unknown> = {}) => ({
  patientId,
  title: 'Rééducation LCA genou droit',
  condition: 'Ligamentoplastie LCA (DIDT) le 2 décembre',
  injuryKey: 'acl',
  goals: 'Reprise de la course à 4 mois',
  startDate: '2026-12-03',
  plannedSessions: 20,
  phases: [
    { title: 'Phase 1 : protection', status: 'in_progress', plannedSessions: 6 },
    { title: 'Phase 2 : renforcement', plannedSessions: 8 },
  ],
  nextStep: 'Travail de l’extension complète',
  privateNotes: 'Patient anxieux, rassurer',
  ...extra,
});

async function confirmedAppointment(patientId: string, createdBy: string, status: AppointmentStatus = 'confirmed') {
  return Appointment.create({
    patient: patientId,
    start: new Date('2026-12-10T13:00:00Z'),
    end: new Date('2026-12-10T14:00:00Z'),
    status,
    source: 'staff',
    createdBy,
  });
}

describe('treatment plans', () => {
  it('creates a plan with phases and lists it with progress', async () => {
    const { admin, patient } = await setup();
    const res = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id)));
    expect(res.status).toBe(201);
    expect(res.body.plan).toMatchObject({ status: 'active', sessionsDone: 0, plannedSessions: 20 });
    expect(res.body.plan.phases).toHaveLength(2);
    expect(res.body.plan.phases[1].status).toBe('upcoming');

    await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      planId: res.body.plan.id,
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
    });
    const list = await admin.agent.get(`/api/treatment/plans?patientId=${patient.user._id}`);
    expect(list.body.items[0].sessionsDone).toBe(1);
  });

  it('only accepts a client account as patient and validates input', async () => {
    const { admin } = await setup();
    const staff = await signedIn({ role: 'staff' });
    const notPatient = await admin.agent.post('/api/treatment/plans').send(planBody(String(staff.user._id)));
    expect(notPatient.body.error.code).toBe('PATIENT_NOT_FOUND');
    const { patient } = await setup();
    const bad = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id), { title: '' }));
    expect(bad.status).toBe(400);
    const unknown = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id), { patient: 'x' }));
    expect(unknown.status).toBe(400);
  });

  it('updates phases and next step, keeping phase ids', async () => {
    const { admin, patient } = await setup();
    const { body } = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id)));
    const [p1, p2] = body.plan.phases;
    const res = await admin.agent.patch(`/api/treatment/plans/${body.plan.id}`).send({
      phases: [
        { id: p1.id, title: p1.title, status: 'done' },
        { id: p2.id, title: p2.title, status: 'in_progress' },
      ],
      nextStep: 'Proprioception unipodale',
      endDate: null,
    });
    expect(res.status).toBe(200);
    expect(res.body.plan.phases.map((p: { id: string; status: string }) => [p.id, p.status])).toEqual([
      [p1.id, 'done'],
      [p2.id, 'in_progress'],
    ]);
    expect(res.body.plan.nextStep).toBe('Proprioception unipodale');
    const bad = await admin.agent.patch(`/api/treatment/plans/${body.plan.id}`).send({ endDate: '2026-01-01' });
    expect(bad.body.error.code).toBe('END_BEFORE_START');
  });

  it('refuses to delete a plan that has sessions', async () => {
    const { admin, patient } = await setup();
    const { body } = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id)));
    await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      planId: body.plan.id,
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
    });
    expect((await admin.agent.delete(`/api/treatment/plans/${body.plan.id}`)).body.error.code).toBe('PLAN_HAS_SESSIONS');
    const empty = await admin.agent.post('/api/treatment/plans').send(planBody(String(patient.user._id)));
    expect((await admin.agent.delete(`/api/treatment/plans/${empty.body.plan.id}`)).status).toBe(204);
  });

  it('follows permissions', async () => {
    const { admin, patient } = await setup();
    const reader = await signedIn({ role: 'staff', permissions: ['sessions.read'] });
    const none = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    const pid = String(patient.user._id);
    await admin.agent.post('/api/treatment/plans').send(planBody(pid));
    expect((await reader.agent.get(`/api/treatment/plans?patientId=${pid}`)).status).toBe(200);
    expect((await reader.agent.post('/api/treatment/plans').send(planBody(pid))).status).toBe(403);
    expect((await none.agent.get(`/api/treatment/plans?patientId=${pid}`)).status).toBe(403);
    expect((await patient.agent.get(`/api/treatment/plans?patientId=${pid}`)).status).toBe(403);
    expect((await patient.agent.post('/api/treatment/sessions').send({ patientId: pid, date: '2026-12-05', durationMinutes: 60 })).status).toBe(403);
  });
});

describe('session records', () => {
  it('records a session from a confirmed appointment and marks it done', async () => {
    const { admin, patient } = await setup();
    const appt = await confirmedAppointment(String(patient.user._id), String(admin.user._id));
    const res = await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      appointmentId: String(appt._id),
      summary: 'Mobilisation, quadriceps isométrique',
      painBefore: 5,
      painAfter: 3,
    });
    expect(res.status).toBe(201);
    expect(res.body.session).toMatchObject({ durationMinutes: 60, painBefore: 5, painAfter: 3 });
    expect(new Date(res.body.session.date).toISOString()).toBe('2026-12-10T13:00:00.000Z');
    expect(res.body.session.therapist.firstName).toBeDefined();
    expect((await Appointment.findById(appt._id))!.status).toBe('completed');

    const again = await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      appointmentId: String(appt._id),
    });
    expect(again.body.error.code).toBe('SESSION_ALREADY_RECORDED');
  });

  it('refuses appointments that are not confirmed or belong to someone else', async () => {
    const { admin, patient } = await setup();
    const other = await signedIn({ role: 'client' });
    const requested = await confirmedAppointment(String(patient.user._id), String(admin.user._id), 'requested');
    const r1 = await admin.agent.post('/api/treatment/sessions').send({ patientId: String(patient.user._id), appointmentId: String(requested._id) });
    expect(r1.body.error.code).toBe('NOT_CONFIRMED');
    const others = await confirmedAppointment(String(other.user._id), String(admin.user._id));
    const r2 = await admin.agent.post('/api/treatment/sessions').send({ patientId: String(patient.user._id), appointmentId: String(others._id) });
    expect(r2.body.error.code).toBe('APPOINTMENT_NOT_FOUND');
  });

  it('requires a date without an appointment and a plan of the same patient', async () => {
    const { admin, patient } = await setup();
    const other = await signedIn({ role: 'client' });
    const noDate = await admin.agent.post('/api/treatment/sessions').send({ patientId: String(patient.user._id), durationMinutes: 60 });
    expect(noDate.status).toBe(400);
    const plan = await admin.agent.post('/api/treatment/plans').send(planBody(String(other.user._id)));
    const wrongPlan = await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      planId: plan.body.plan.id,
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
    });
    expect(wrongPlan.body.error.code).toBe('PLAN_NOT_FOUND');
    const pain = await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
      painBefore: 11,
    });
    expect(pain.status).toBe(400);
  });

  it('edits and deletes a session', async () => {
    const { admin, patient } = await setup();
    const { body } = await admin.agent.post('/api/treatment/sessions').send({
      patientId: String(patient.user._id),
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
      painBefore: 4,
    });
    const edited = await admin.agent.patch(`/api/treatment/sessions/${body.session.id}`).send({ summary: 'Vélo 10 min', painBefore: null });
    expect(edited.body.session.summary).toBe('Vélo 10 min');
    expect(edited.body.session.painBefore).toBeUndefined();
    expect((await admin.agent.delete(`/api/treatment/sessions/${body.session.id}`)).status).toBe(204);
  });
});

describe('patient view', () => {
  it('shows the process and sessions without internal notes or other patients', async () => {
    const { admin, patient } = await setup();
    const other = await signedIn({ role: 'client' });
    const pid = String(patient.user._id);
    const plan = await admin.agent.post('/api/treatment/plans').send(planBody(pid));
    await admin.agent.post('/api/treatment/plans').send(planBody(pid, { title: 'Annulé', status: 'cancelled' }));
    await admin.agent.post('/api/treatment/plans').send(planBody(String(other.user._id), { title: 'Autre' }));
    await admin.agent.post('/api/treatment/sessions').send({
      patientId: pid,
      planId: plan.body.plan.id,
      date: '2026-12-05T09:00:00Z',
      durationMinutes: 60,
      summary: 'Glaçage, flexion 90°',
      homeExercises: 'Contractions quadriceps 3x10',
      privateNotes: 'Douleur exagérée ?',
    });

    const res = await patient.agent.get('/api/treatment/me');
    expect(res.status).toBe(200);
    expect(res.body.plans).toHaveLength(1);
    expect(res.body.plans[0]).toMatchObject({ title: 'Rééducation LCA genou droit', nextStep: 'Travail de l’extension complète', sessionsDone: 1 });
    expect(res.body.plans[0].privateNotes).toBeUndefined();
    expect(res.body.plans[0].createdBy).toBeUndefined();
    expect(res.body.sessions).toHaveLength(1);
    expect(res.body.sessions[0]).toMatchObject({ summary: 'Glaçage, flexion 90°', homeExercises: 'Contractions quadriceps 3x10' });
    expect(res.body.sessions[0].privateNotes).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('Douleur exagérée');

    expect((await admin.agent.get('/api/treatment/me')).status).toBe(403);
  });
});
