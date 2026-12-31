/**
 * Builds a realistic demo clinic: team, patients, working hours, treatment
 * plans with their sessions, appointments (past, today, upcoming, pending),
 * bills with payments, notifications and the public website pages.
 *
 * Everything is derived from "now", so the agenda always has a past and a
 * future, and from a fixed random seed, so two runs give the same clinic.
 */
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { Appointment, type AppointmentStatus, type IAppointment } from '../../models/Appointment.js';
import { AvailabilityRule } from '../../models/AvailabilityRule.js';
import { ClinicSettings, getClinicSettings } from '../../models/ClinicSettings.js';
import { ContentPage } from '../../models/ContentPage.js';
import { Invoice, nextInvoiceNumber, type IInvoiceItem, type IPayment, type PaymentMethod } from '../../models/Invoice.js';
import { Notification, type NotificationType } from '../../models/Notification.js';
import { ScheduleException } from '../../models/ScheduleException.js';
import { TreatmentPlan, type IPhase } from '../../models/TreatmentPlan.js';
import { TreatmentSession } from '../../models/TreatmentSession.js';
import { User, type UserDocument } from '../../models/User.js';
import { appointmentManagers } from '../../modules/notifications/notifications.service.js';
import { computeSlots } from '../../modules/schedule/schedule.service.js';
import type { Slot } from '../../modules/schedule/slots.js';
import { starterPages } from '../starterContent.js';
import { seedActivityLog } from './demoActivity.js';
import {
  ADMIN_PROFILE,
  CANCEL_REASONS,
  CLINIC,
  DEMO_PASSWORD,
  PATIENTS,
  PROTOCOLS,
  REQUEST_NOTES,
  STAFF,
  type DemoPatient,
  type Protocol,
} from './demoData.js';

export interface DemoSummary {
  admin: string;
  staff: string[];
  patients: number;
  plans: number;
  sessions: number;
  appointments: Record<string, number>;
  invoices: number;
  pages: number;
  activity: number;
}

/** Small deterministic random generator (mulberry32). */
function random(seed: number) {
  let a = seed;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
  };
}

const HISTORY_DAYS = 150;
const FUTURE_DAYS = 21;

export async function seedDemo(options: { now?: Date; existingAdmin?: UserDocument | null } = {}): Promise<DemoSummary> {
  const rng = random(2026);
  const now = options.now ?? new Date();

  // ---- Settings and working hours -------------------------------------------------
  await ClinicSettings.updateOne(
    { key: 'clinic' },
    { $set: { ...CLINIC, isDemo: true, sessionDurationMinutes: 60, defaultCapacity: 3, bookingWindowDays: 60, minBookingNoticeHours: 2, minCancelNoticeHours: 24, maxPendingRequestsPerPatient: 3 } },
    { upsert: true },
  );
  const settings = await getClinicSettings();
  const tz = settings.timezone;
  const today = DateTime.fromJSDate(now, { zone: tz }).startOf('day');

  // ---- Team -------------------------------------------------------------------------
  // One bcrypt hash shared by every demo account keeps the seed fast.
  const hasher = new User();
  await hasher.setPassword(DEMO_PASSWORD);
  const demoHash = hasher.passwordHash;

  // An admin created with seed:admin is kept as is, with its own password.
  let admin = options.existingAdmin ?? null;
  if (!admin) {
    admin = await User.create({ role: 'admin', ...ADMIN_PROFILE, preferredLanguage: 'fr', passwordHash: demoHash, passwordChangedAt: now, mustChangePassword: false });
  }

  const staff: Record<string, UserDocument> = {};
  for (const s of STAFF) {
    staff[s.key] = await User.create({
      role: 'staff',
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      phone: s.phone,
      gender: s.gender,
      permissions: s.permissions,
      preferredLanguage: 'fr',
      passwordHash: demoHash,
      passwordChangedAt: now,
      mustChangePassword: false,
      createdBy: admin._id,
    });
  }
  const sonia = staff.sonia!;
  const youssef = staff.youssef!;

  await AvailabilityRule.insertMany([
    { weekdays: [1, 3, 5], startTime: '08:00', endTime: '12:00', label: 'Matinées', createdBy: admin._id },
    { weekdays: [2, 4], startTime: '14:00', endTime: '19:00', label: 'Après-midi', createdBy: admin._id },
    { weekdays: [6], startTime: '09:00', endTime: '12:00', capacity: 2, label: 'Samedi matin', createdBy: admin._id },
  ]);
  const nextOf = (weekday: number, weeksAhead = 0) => {
    const d = today.plus({ days: ((weekday - today.weekday + 7) % 7 || 7) + weeksAhead * 7 });
    return d.toISODate()!;
  };
  const holiday = nextOf(5, 2);
  await ScheduleException.insertMany([
    { kind: 'closed', dateFrom: holiday, dateTo: holiday, reason: 'Cabinet fermé (congé)', createdBy: admin._id },
    { kind: 'capacity', dateFrom: nextOf(3), dateTo: nextOf(3), startTime: '08:00', capacity: 1, reason: 'Bilan long prévu', createdBy: admin._id },
    { kind: 'extra', dateFrom: nextOf(4), dateTo: nextOf(4), startTime: '19:00', reason: 'Créneau supplémentaire du soir', createdBy: admin._id },
  ]);

  // ---- Public website ------------------------------------------------------------
  for (const p of starterPages) {
    await ContentPage.updateOne(
      { slug: p.slug },
      { $setOnInsert: { ...p, published: true, gallery: [], videos: [], updatedBy: admin._id } },
      { upsert: true },
    );
  }

  // ---- Slots and seat bookkeeping -------------------------------------------------
  const slots: Slot[] = [];
  for (let from = today.minus({ days: HISTORY_DAYS }); from <= today.plus({ days: FUTURE_DAYS }); from = from.plus({ days: 60 })) {
    const to = DateTime.min(from.plus({ days: 59 }), today.plus({ days: FUTURE_DAYS }));
    slots.push(...(await computeSlots(from.toISODate()!, to.toISODate()!)).slots);
  }
  const seats = new Map<string, number>();
  const hasSeat = (s: Slot) => (seats.get(s.start) ?? 0) < s.capacity;
  const takeSeat = (s: Slot) => seats.set(s.start, (seats.get(s.start) ?? 0) + 1);
  const isPast = (s: Slot) => new Date(s.end).getTime() <= now.getTime();
  const weekday = (s: Slot) => DateTime.fromISO(s.date).weekday;

  /** Slots matching the patient's habits, falling back to the next hour of the same day. */
  const candidates = (p: DemoPatient, list: Slot[]) => {
    const byDay = new Map<string, Slot[]>();
    for (const s of list) if (p.days.includes(weekday(s))) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
    const out: Slot[] = [];
    for (const daySlots of byDay.values()) {
      const preferred = daySlots.findIndex((s) => s.time === p.time);
      const ordered = preferred >= 0 ? [...daySlots.slice(preferred), ...daySlots.slice(0, preferred).reverse()] : daySlots;
      const free = ordered.find(hasSeat);
      if (free) out.push(free);
    }
    return out;
  };

  // ---- Patients and their history --------------------------------------------------
  const appointmentDocs: Partial<IAppointment>[] = [];
  const notifications: { recipient: Types.ObjectId; type: NotificationType; appointment?: Types.ObjectId; data: Record<string, unknown>; readAt?: Date; createdAt: Date }[] = [];
  const managers = () => appointmentManagers();
  let sessionCount = 0;
  let planCount = 0;
  const invoiceDrafts: { patient: Types.ObjectId; issueDate: Date; items: IInvoiceItem[]; payments: IPayment[]; status?: 'cancelled'; cancelReason?: string; cancelledAt?: Date; notes?: string }[] = [];

  const pastSlots = slots.filter(isPast).reverse(); // most recent first
  const futureSlots = slots.filter((s) => new Date(s.start).getTime() > now.getTime() + 2 * 3600_000);

  for (const [index, p] of PATIENTS.entries()) {
    const patient = await User.create({
      role: 'client',
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      phone: p.phone,
      gender: p.gender,
      dateOfBirth: new Date(Date.UTC(p.birthYear, rng.int(0, 11), rng.int(1, 28))),
      preferredLanguage: p.language,
      passwordHash: demoHash,
      passwordChangedAt: now,
      mustChangePassword: false,
      isActive: p.isActive ?? true,
      createdBy: index % 3 === 0 ? admin._id : sonia._id,
    });
    const therapist = p.therapist === 'youssef' ? youssef : admin;
    const name = `${p.firstName} ${p.lastName}`;

    // Where this patient's history ends: today for active ones, weeks ago for others.
    const endOffsetDays = p.stage === 'completed' ? rng.int(14, 45) : p.stage === 'paused' ? 30 : 0;
    const historyEnd = now.getTime() - endOffsetDays * 86_400_000;
    const history = candidates(p, pastSlots.filter((s) => new Date(s.end).getTime() <= historyEnd));

    // Walk back in time: sessions, with the odd missed or cancelled appointment in between.
    type Visit = { slot: Slot; status: AppointmentStatus };
    const visits: Visit[] = [];
    let done = 0;
    for (const slot of history) {
      if (done >= p.sessionsDone) break;
      const roll = rng.next();
      const status: AppointmentStatus = roll < 0.03 ? 'no_show' : roll < 0.08 ? 'cancelled' : 'completed';
      if (status === 'completed') done++;
      if (status !== 'cancelled') takeSeat(slot);
      visits.push({ slot, status });
    }
    visits.reverse();

    // The account was opened a few days before the first visit, so "new patients per month" looks real.
    const firstVisit = visits[0] ? new Date(visits[0].slot.start).getTime() : now.getTime() - rng.int(1, 10) * 86_400_000;
    // Straight to the collection: Mongoose treats createdAt as immutable.
    await User.collection.updateOne({ _id: patient._id }, { $set: { createdAt: new Date(Math.min(firstVisit - rng.int(1, 6) * 86_400_000, now.getTime())) } });

    // Two active patients came recently but their session is not written up yet.
    if (p.stage === 'active' && (index === 0 || index === 2) && visits.at(-1)?.status === 'completed') {
      visits.at(-1)!.status = 'confirmed';
    }

    // ---- Treatment plan
    const protocol: Protocol | undefined = p.protocol ? PROTOCOLS[p.protocol] : undefined;
    let planId: Types.ObjectId | undefined;
    const totalPlanned = protocol ? protocol.phases.reduce((n, ph) => n + ph.sessions, 0) : 0;
    const phaseAt = (n: number) => {
      let acc = 0;
      for (const [i, ph] of protocol!.phases.entries()) {
        acc += ph.sessions;
        if (n < acc) return i;
      }
      return protocol!.phases.length - 1;
    };
    if (protocol) {
      const current = p.stage === 'completed' ? protocol.phases.length : phaseAt(p.sessionsDone);
      const phases: Partial<IPhase>[] = protocol.phases.map((ph, i) => ({
        title: ph.title,
        description: ph.description,
        plannedSessions: ph.sessions,
        status: i < current ? 'done' : i === current ? 'in_progress' : 'upcoming',
      }));
      const firstVisit = visits[0]?.slot.start ?? now.toISOString();
      const lastVisit = visits.at(-1)?.slot.start;
      const plan = await TreatmentPlan.create({
        patient: patient._id,
        title: protocol.title,
        condition: protocol.condition,
        injuryKey: protocol.injuryKey,
        goals: protocol.goals,
        status: p.stage === 'completed' ? 'completed' : p.stage === 'paused' ? 'paused' : 'active',
        startDate: DateTime.fromISO(firstVisit).setZone(tz).startOf('day').toJSDate(),
        endDate: p.stage === 'completed' && lastVisit ? DateTime.fromISO(lastVisit).setZone(tz).startOf('day').toJSDate() : undefined,
        plannedSessions: totalPlanned,
        phases,
        nextStep:
          p.stage === 'completed'
            ? 'Traitement terminé. Continuez le programme d’entretien remis lors de la dernière séance et n’hésitez pas à nous contacter en cas de gêne.'
            : p.stage === 'paused'
              ? 'Traitement en pause à votre demande. Réservez un créneau quand vous souhaitez reprendre.'
              : protocol.phases[current]!.nextStep,
        privateNotes: protocol.privateNotes,
        createdBy: admin._id,
      });
      planId = plan._id;
      planCount++;
    }

    // ---- Appointments and sessions
    const sessions: { _id: Types.ObjectId; date: Date }[] = [];
    let sessionIndex = 0;
    for (const v of visits) {
      const apptId = new Types.ObjectId();
      const viaRequest = rng.chance(0.6);
      const start = new Date(v.slot.start);
      appointmentDocs.push({
        _id: apptId,
        patient: patient._id,
        start,
        end: new Date(v.slot.end),
        status: v.status,
        holdsSeat: v.status === 'confirmed',
        source: viaRequest ? 'patient_request' : 'staff',
        createdBy: viaRequest ? patient._id : sonia._id,
        ...(viaRequest ? { decidedBy: rng.chance(0.5) ? admin._id : sonia._id, decidedAt: new Date(start.getTime() - rng.int(2, 6) * 86_400_000) } : {}),
        ...(v.status === 'cancelled' ? { cancelledBy: patient._id, cancelledAt: new Date(start.getTime() - rng.int(26, 72) * 3600_000), decisionReason: rng.pick(CANCEL_REASONS) } : {}),
        ...(v.status === 'no_show' ? { staffNote: 'Absent, pas prévenu. Rappelé le jour même.' } : {}),
      });
      if (v.status !== 'completed' || !protocol) continue;
      const progress = totalPlanned > 1 ? Math.min(sessionIndex / (totalPlanned - 1), 1) : 1;
      const phase = protocol.phases[phaseAt(sessionIndex)]!;
      const note = phase.notes[Math.min(Math.floor((sessionIndex % phase.sessions) / Math.max(phase.sessions / phase.notes.length, 1)), phase.notes.length - 1)]!;
      const pain = Math.round(protocol.pain[0] + (protocol.pain[1] - protocol.pain[0]) * progress + (rng.next() - 0.5) * 1.5);
      const painBefore = Math.max(0, Math.min(10, pain));
      const sessionId = new Types.ObjectId();
      await TreatmentSession.create({
        _id: sessionId,
        patient: patient._id,
        plan: planId,
        appointment: apptId,
        date: start,
        durationMinutes: 60,
        therapist: therapist._id,
        summary: note.summary,
        homeExercises: note.homeExercises,
        painBefore,
        painAfter: Math.max(0, painBefore - rng.int(1, 2)),
        privateNotes: rng.chance(0.15) ? 'Patient motivé, bonne observance du programme à domicile.' : undefined,
        createdBy: therapist._id,
      });
      sessions.push({ _id: sessionId, date: start });
      sessionIndex++;
      sessionCount++;
    }

    // ---- Upcoming appointments
    if (p.stage === 'active' || p.stage === 'new') {
      const upcoming = candidates(p, futureSlots).slice(0, p.stage === 'new' ? 1 : rng.int(2, 3));
      for (const [i, slot] of upcoming.entries()) {
        const pending = p.stage === 'new' || (i === upcoming.length - 1 && rng.chance(0.4));
        const apptId = new Types.ObjectId();
        const start = new Date(slot.start);
        const requestedAt = new Date(Math.min(now.getTime() - rng.int(1, 30) * 3600_000, start.getTime()));
        takeSeat(slot);
        appointmentDocs.push({
          _id: apptId,
          patient: patient._id,
          start,
          end: new Date(slot.end),
          status: pending ? 'requested' : 'confirmed',
          holdsSeat: true,
          source: pending || rng.chance(0.5) ? 'patient_request' : 'staff',
          createdBy: patient._id,
          patientNote: pending ? (p.stage === 'new' ? REQUEST_NOTES[0] : rng.pick(REQUEST_NOTES)) : undefined,
          ...(pending ? {} : { decidedBy: sonia._id, decidedAt: requestedAt }),
        });
        if (pending) {
          for (const recipient of await managers()) {
            notifications.push({ recipient, type: 'appointment.requested', appointment: apptId, data: { patientName: name, start }, createdAt: requestedAt });
          }
        } else {
          notifications.push({ recipient: patient._id, type: 'appointment.approved', appointment: apptId, data: { start }, createdAt: requestedAt, readAt: rng.chance(0.5) ? now : undefined });
        }
      }
    }

    // ---- Bills: grouped as the patient pays, the latest sessions not billed yet
    if (protocol && sessions.length) {
      const keepUnbilled = p.stage === 'completed' ? 0 : p.billEvery === 1 ? 1 : sessions.length % p.billEvery;
      const billable = sessions.slice(0, sessions.length - keepUnbilled);
      for (let i = 0; i < billable.length; i += p.billEvery) {
        const group = billable.slice(i, i + p.billEvery);
        const items: IInvoiceItem[] = group.map((s) => ({
          _id: new Types.ObjectId(),
          description: `Séance de kinésithérapie — ${DateTime.fromJSDate(s.date, { zone: tz }).toFormat('dd/MM/yyyy')}`,
          quantity: 1,
          unitPrice: protocol.price,
          session: s._id,
        }));
        if (i === 0) items.unshift({ _id: new Types.ObjectId(), description: 'Bilan kinésithérapique initial', quantity: 1, unitPrice: 20_000 });
        const issueDate = DateTime.fromJSDate(group.at(-1)!.date, { zone: tz }).startOf('day').toJSDate();
        invoiceDrafts.push({ patient: patient._id, issueDate, items, payments: [] });
      }
    }
  }

  // A slot that is full next week, so patients see "Full" in the booking calendar.
  const busy = futureSlots.find((s) => s.time === '18:00' && weekday(s) === 2 && hasSeat(s));
  if (busy) {
    const regulars = await User.find({ role: 'client', isActive: true, email: { $in: ['walid.benyoussef@example.com', 'salma.ferchichi@example.com', 'karim.mansouri@example.com'] } });
    for (const u of regulars) {
      if (!hasSeat(busy)) break;
      if (appointmentDocs.some((a) => String(a.patient) === String(u._id) && a.start?.toISOString() === busy.start)) continue;
      takeSeat(busy);
      appointmentDocs.push({ patient: u._id, start: new Date(busy.start), end: new Date(busy.end), status: 'confirmed', holdsSeat: true, source: 'staff', createdBy: sonia._id });
    }
  }

  // A request the clinic had to decline, and a late cancellation the team was told about.
  const omar = await User.findOne({ email: 'omar.kefi@example.com' });
  const declinedSlot = pastSlots.find((s) => weekday(s) === 2 && s.time === '18:00');
  if (omar && declinedSlot) {
    const id = new Types.ObjectId();
    appointmentDocs.push({
      _id: id,
      patient: omar._id,
      start: new Date(declinedSlot.start),
      end: new Date(declinedSlot.end),
      status: 'declined',
      holdsSeat: false,
      source: 'patient_request',
      createdBy: omar._id,
      decidedBy: sonia._id,
      decidedAt: new Date(new Date(declinedSlot.start).getTime() - 2 * 86_400_000),
      decisionReason: 'Ce créneau est réservé au suivi post-opératoire. Nous vous proposons le mardi suivant.',
    });
    notifications.push({ recipient: omar._id, type: 'appointment.declined', appointment: id, data: { start: new Date(declinedSlot.start), reason: 'Ce créneau est réservé au suivi post-opératoire.' }, createdAt: new Date(new Date(declinedSlot.start).getTime() - 2 * 86_400_000), readAt: now });
  }
  const lateCancel = appointmentDocs.filter((a) => a.status === 'cancelled').at(-1);
  if (lateCancel) {
    const p = await User.findById(lateCancel.patient);
    for (const recipient of await managers()) {
      notifications.push({ recipient, type: 'appointment.cancelled_by_patient', appointment: lateCancel._id, data: { patientName: `${p!.firstName} ${p!.lastName}`, start: lateCancel.start }, createdAt: lateCancel.cancelledAt!, readAt: now });
    }
  }

  // Inserted raw so the past keeps its own dates; holdsSeat set above like the model does.
  await Appointment.insertMany(appointmentDocs);

  // ---- Bills in date order, so numbers follow the calendar ---------------------------
  invoiceDrafts.sort((a, b) => a.issueDate.getTime() - b.issueDate.getTime());
  const methods: PaymentMethod[] = ['cash', 'cash', 'cash', 'cash', 'card', 'card', 'cheque', 'transfer'];
  let invoiceCount = 0;
  let cancelledOne = false;
  for (const draft of invoiceDrafts) {
    const issue = DateTime.fromJSDate(draft.issueDate, { zone: tz });
    const ageDays = Math.floor(today.diff(issue, 'days').days);
    const total = draft.items.reduce((n, i) => n + i.quantity * i.unitPrice, 0);
    const recordedBy = rng.chance(0.7) ? sonia._id : admin._id;
    const payDate = () => DateTime.min(issue.plus({ days: rng.int(0, 7), hours: 12 }), DateTime.fromJSDate(now, { zone: tz })).toJSDate();
    const pay = (amount: number): IPayment => {
      const method = rng.pick(methods);
      return {
        _id: new Types.ObjectId(),
        amount,
        date: payDate(),
        method,
        reference: method === 'cheque' ? `Chèque n° ${rng.int(1_000_000, 9_999_999)}` : method === 'transfer' ? `Virement ${rng.pick(['BIAT', 'STB', 'BNA', 'Attijari'])}` : undefined,
        recordedBy,
      };
    };
    const roll = rng.next();
    if (ageDays > 30 || roll < 0.55) draft.payments.push(pay(total));
    else if (roll < 0.8) draft.payments.push(pay(Math.max(5_000, Math.floor(total / 2 / 5_000) * 5_000)));

    // One bill issued by mistake and cancelled, replaced by the next one.
    if (!cancelledOne && ageDays > 20 && draft.items.length > 2) {
      cancelledOne = true;
      const wrong = new Invoice({
        number: await nextInvoiceNumber(issue.year),
        patient: draft.patient,
        issueDate: draft.issueDate,
        items: draft.items.map((i) => ({ description: i.description, quantity: i.quantity, unitPrice: i.unitPrice + 5_000 })),
        payments: [],
        status: 'cancelled',
        cancelledAt: draft.issueDate,
        cancelReason: 'Erreur de tarif, remplacée par la facture suivante.',
        createdBy: admin._id,
      });
      await wrong.save();
      invoiceCount++;
    }

    const invoice = new Invoice({
      number: await nextInvoiceNumber(issue.year),
      patient: draft.patient,
      issueDate: draft.issueDate,
      dueDate: issue.plus({ days: 15 }).toJSDate(),
      items: draft.items,
      payments: draft.payments,
      notes: draft.items.length > 5 ? 'Forfait de séances. Merci de conserver cette facture pour votre assurance.' : undefined,
      createdBy: recordedBy,
    });
    await invoice.save();
    invoiceCount++;
    const sessionIds = draft.items.flatMap((i) => (i.session ? [i.session] : []));
    if (sessionIds.length) await TreatmentSession.updateMany({ _id: { $in: sessionIds } }, { $set: { invoice: invoice._id } });
  }

  // Raw insert keeps each notification's own date. Unread ones have no readAt at all.
  if (notifications.length) {
    await Notification.collection.insertMany(notifications.map(({ readAt, ...n }) => ({ ...n, ...(readAt ? { readAt } : {}) })));
  }

  const activity = await seedActivityLog({ now, timezone: tz, rng });

  // Last: a demo without this date was interrupted half-way.
  await ClinicSettings.updateOne({ key: 'clinic' }, { $set: { demoSeededAt: now } });

  const appointments: Record<string, number> = {};
  for (const a of appointmentDocs) appointments[a.status!] = (appointments[a.status!] ?? 0) + 1;
  return {
    admin: admin.email ?? admin.phone ?? '',
    staff: Object.values(staff).map((s) => s.email!),
    patients: PATIENTS.length,
    plans: planCount,
    sessions: sessionCount,
    appointments,
    invoices: invoiceCount,
    pages: await ContentPage.countDocuments(),
    activity,
  };
}
