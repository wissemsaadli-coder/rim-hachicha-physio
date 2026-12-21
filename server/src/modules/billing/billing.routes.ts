import { Router } from 'express';
import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { INVOICE_STATUSES, Invoice, PAYMENT_METHODS, nextInvoiceNumber, type InvoiceDocument } from '../../models/Invoice.js';
import { TreatmentSession } from '../../models/TreatmentSession.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { objectId, paginationSchema } from '../../utils/validation.js';
import { requirePatient } from '../patients.js';
import { realtime } from '../../realtime/realtime.js';

export const billingRouter = Router();
billingRouter.use(authenticate);

const idParams = z.object({ id: objectId });
const day = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), 'INVALID_DATE');
const millimes = z.number().int().min(0).max(100_000_000);

/** Today in the clinic's time zone, stored like any calendar date (midnight UTC). */
async function clinicToday() {
  const { timezone } = await getClinicSettings();
  return new Date(DateTime.now().setZone(timezone).toISODate()!);
}

/** Practice details printed on the bill. */
async function issuer() {
  const s = await getClinicSettings();
  return { name: s.clinicName, nameAr: s.clinicNameAr || undefined, address: s.clinicAddress, phone: s.clinicPhone, email: s.clinicEmail, taxId: s.taxId };
}

/** Patients see their bills without who recorded what. */
function invoiceForPatient(inv: InvoiceDocument) {
  const json = inv.toJSON() as unknown as Record<string, unknown> & { payments: Record<string, unknown>[] };
  delete json.createdBy;
  json.payments = json.payments.map(({ recordedBy: _r, ...p }) => p);
  return json;
}

// ---------- Patients ----------

billingRouter.get('/me', requireRole('client'), async (req, res) => {
  const items = await Invoice.find({ patient: req.user!._id, status: { $ne: 'cancelled' } }).sort({ issueDate: -1 }).limit(500);
  const balance = items.reduce((sum, i) => sum + i.balance, 0);
  res.json({ items: items.map(invoiceForPatient), balance });
});

billingRouter.get('/me/:id', requireRole('client'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const inv = await Invoice.findOne({ _id: params.id, patient: req.user!._id });
  if (!inv) throw AppError.notFound('INVOICE_NOT_FOUND');
  res.json({ invoice: invoiceForPatient(inv), issuer: await issuer(), patient: req.user });
});

// ---------- Staff ----------

const listQuery = paginationSchema.extend({
  patientId: objectId.optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  from: day.optional(),
  to: day.optional(),
});

billingRouter.get('/', requirePermission('billing.read'), validate({ query: listQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listQuery }>(req);
  const filter: Record<string, unknown> = {};
  if (query.patientId) filter.patient = new Types.ObjectId(query.patientId);
  if (query.status) filter.status = query.status;
  if (query.from || query.to) {
    filter.issueDate = {
      ...(query.from ? { $gte: query.from } : {}),
      ...(query.to ? { $lte: DateTime.fromJSDate(query.to).endOf('day').toJSDate() } : {}),
    };
  }
  const [items, total, sums] = await Promise.all([
    Invoice.find(filter)
      .sort({ issueDate: -1, number: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate('patient', 'firstName lastName phone email'),
    Invoice.countDocuments(filter),
    Invoice.aggregate<{ total: number; paid: number; balance: number }>([
      { $match: { ...filter, status: { $ne: 'cancelled' }, ...(query.status ? { status: query.status } : {}) } },
      { $group: { _id: null, total: { $sum: '$total' }, paid: { $sum: '$paid' }, balance: { $sum: '$balance' } } },
    ]),
  ]);
  const { total: invoiced = 0, paid = 0, balance = 0 } = sums[0] ?? {};
  res.json({ items, total, page: query.page, limit: query.limit, pages: Math.ceil(total / query.limit), totals: { invoiced, paid, balance } });
});

const unbilledQuery = z.object({ patientId: objectId });

/** Sessions of a patient that are not on any bill yet, to bill them in one go. */
billingRouter.get('/unbilled-sessions', requirePermission('billing.write'), validate({ query: unbilledQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof unbilledQuery }>(req);
  const items = await TreatmentSession.find({ patient: query.patientId, invoice: { $exists: false } })
    .sort({ date: 1 })
    .select('date durationMinutes plan');
  res.json({ items, defaultSessionPrice: (await getClinicSettings()).defaultSessionPrice });
});

billingRouter.get('/:id', requirePermission('billing.read'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const inv = await Invoice.findById(params.id)
    .populate('patient', 'firstName lastName phone email')
    .populate('payments.recordedBy', 'firstName lastName');
  if (!inv) throw AppError.notFound('INVOICE_NOT_FOUND');
  res.json({ invoice: inv, issuer: await issuer() });
});

const itemInput = z
  .object({
    description: z.string().trim().min(1, 'REQUIRED').max(200),
    quantity: z.number().int().min(1).max(1000),
    unitPrice: millimes,
    sessionId: objectId.optional(),
  })
  .strict();

const invoiceFields = {
  issueDate: day.optional(),
  dueDate: day.nullable().optional(),
  items: z.array(itemInput).min(1, 'ITEMS_REQUIRED').max(100),
  notes: z.string().trim().max(1000).optional(),
};
const createInvoiceSchema = z.object({ patientId: objectId, ...invoiceFields }).strict();
const updateInvoiceSchema = z.object(invoiceFields).partial().strict();

/** Checks that linked sessions belong to the patient and are not billed elsewhere. */
async function checkSessions(items: z.infer<typeof itemInput>[], patientId: Types.ObjectId | string, invoiceId?: Types.ObjectId) {
  const ids = items.flatMap((i) => (i.sessionId ? [i.sessionId] : []));
  if (new Set(ids).size !== ids.length) throw AppError.badRequest('SESSION_LISTED_TWICE');
  if (!ids.length) return [];
  const sessions = await TreatmentSession.find({ _id: { $in: ids } }).select('patient invoice');
  for (const id of ids) {
    const s = sessions.find((x) => String(x._id) === id);
    if (!s || String(s.patient) !== String(patientId)) throw AppError.badRequest('SESSION_NOT_FOUND');
    if (s.invoice && (!invoiceId || !s.invoice.equals(invoiceId))) throw AppError.conflict('SESSION_INVOICED');
  }
  return ids;
}

function toItems(items: z.infer<typeof itemInput>[]) {
  return items.map(({ sessionId, ...i }) => ({ ...i, ...(sessionId ? { session: sessionId } : {}) }));
}

/**
 * Links sessions to an invoice only if they are still unbilled. Two bills
 * created at the same moment can never both claim a session.
 */
async function claimSessions(ids: string[], invoiceId: Types.ObjectId) {
  if (!ids.length) return;
  const alreadyMine = new Set(
    (await TreatmentSession.find({ _id: { $in: ids }, invoice: invoiceId }).select('_id')).map((x) => String(x._id)),
  );
  const res = await TreatmentSession.updateMany(
    { _id: { $in: ids }, $or: [{ invoice: { $exists: false } }, { invoice: invoiceId }] },
    { $set: { invoice: invoiceId } },
  );
  if (res.matchedCount !== ids.length) {
    const claimed = ids.filter((id) => !alreadyMine.has(id));
    await TreatmentSession.updateMany({ _id: { $in: claimed }, invoice: invoiceId }, { $unset: { invoice: 1 } });
    throw AppError.conflict('SESSION_INVOICED');
  }
}

billingRouter.post('/', requirePermission('billing.write'), validate({ body: createInvoiceSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createInvoiceSchema }>(req);
  await requirePatient(body.patientId);
  const sessionIds = await checkSessions(body.items, body.patientId);
  const settings = await getClinicSettings();
  const issueDate = body.issueDate ?? (await clinicToday());
  const year = DateTime.fromJSDate(issueDate, { zone: settings.timezone }).year;

  // Sessions are claimed before a number is taken, so a lost race burns no number.
  const invoiceId = new Types.ObjectId();
  await claimSessions(sessionIds, invoiceId);
  let invoice;
  try {
    invoice = await Invoice.create({
      _id: invoiceId,
      number: await nextInvoiceNumber(year),
      patient: body.patientId,
      issueDate,
      ...(body.dueDate ? { dueDate: body.dueDate } : {}),
      items: toItems(body.items),
      notes: body.notes,
      total: 0,
      createdBy: req.user!._id,
    });
  } catch (err) {
    await TreatmentSession.updateMany({ invoice: invoiceId }, { $unset: { invoice: 1 } });
    throw err;
  }
  await audit(req, { action: 'invoice.created', targetType: 'Invoice', targetId: invoice._id, patient: invoice.patient, metadata: { number: invoice.number, total: invoice.total } });
  realtime.invoicesChanged(invoice.patient);
  res.status(201).json({ invoice });
});

async function loadOpen(id: string) {
  const inv = await Invoice.findById(id);
  if (!inv) throw AppError.notFound('INVOICE_NOT_FOUND');
  if (inv.status === 'cancelled') throw AppError.conflict('INVOICE_CANCELLED');
  return inv;
}

billingRouter.patch(
  '/:id',
  requirePermission('billing.write'),
  validate({ params: idParams, body: updateInvoiceSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof updateInvoiceSchema }>(req);
    const inv = await loadOpen(params.id);
    if (body.items) {
      // Amounts are frozen once money has been received: cancel and re-issue instead.
      if (inv.payments.length) throw AppError.conflict('INVOICE_HAS_PAYMENTS');
      const ids = await checkSessions(body.items, inv.patient, inv._id);
      await claimSessions(ids, inv._id);
      await TreatmentSession.updateMany({ invoice: inv._id, _id: { $nin: ids } }, { $unset: { invoice: 1 } });
      inv.set('items', toItems(body.items));
    }
    if (body.issueDate) inv.issueDate = body.issueDate;
    if (body.dueDate !== undefined) inv.set('dueDate', body.dueDate ?? undefined);
    if (body.notes !== undefined) inv.notes = body.notes;
    await inv.save();
    await audit(req, { action: 'invoice.updated', targetType: 'Invoice', targetId: inv._id, patient: inv.patient });
    realtime.invoicesChanged(inv.patient);
    res.json({ invoice: inv });
  },
);

const paymentSchema = z
  .object({
    amount: z.number().int().min(1).max(100_000_000),
    date: day.optional(),
    method: z.enum(PAYMENT_METHODS),
    reference: z.string().trim().max(100).optional(),
  })
  .strict();

billingRouter.post(
  '/:id/payments',
  requirePermission('billing.write'),
  validate({ params: idParams, body: paymentSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof paymentSchema }>(req);
    const inv = await loadOpen(params.id);
    if (body.amount > inv.balance) throw AppError.badRequest('PAYMENT_EXCEEDS_BALANCE', { balance: inv.balance });
    inv.payments.push({ ...body, date: body.date ?? (await clinicToday()), recordedBy: req.user!._id } as never);
    await inv.save();
    await audit(req, { action: 'invoice.payment_added', targetType: 'Invoice', targetId: inv._id, patient: inv.patient, metadata: { amount: body.amount, method: body.method } });
    realtime.invoicesChanged(inv.patient);
    res.status(201).json({ invoice: inv });
  },
);

const paymentParams = z.object({ id: objectId, paymentId: objectId });

billingRouter.delete(
  '/:id/payments/:paymentId',
  requirePermission('billing.write'),
  validate({ params: paymentParams }),
  async (req, res) => {
    const { params } = getValidated<{ params: typeof paymentParams }>(req);
    const inv = await loadOpen(params.id);
    const payment = inv.payments.find((p) => String(p._id) === params.paymentId);
    if (!payment) throw AppError.notFound('PAYMENT_NOT_FOUND');
    inv.payments = inv.payments.filter((p) => String(p._id) !== params.paymentId);
    await inv.save();
    await audit(req, { action: 'invoice.payment_removed', targetType: 'Invoice', targetId: inv._id, patient: inv.patient, metadata: { amount: payment.amount } });
    realtime.invoicesChanged(inv.patient);
    res.json({ invoice: inv });
  },
);

const cancelSchema = z.object({ reason: z.string().trim().max(300).optional() }).strict();

billingRouter.post(
  '/:id/cancel',
  requirePermission('billing.write'),
  validate({ params: idParams, body: cancelSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof cancelSchema }>(req);
    const inv = await loadOpen(params.id);
    if (inv.payments.length) throw AppError.conflict('INVOICE_HAS_PAYMENTS');
    inv.status = 'cancelled';
    inv.cancelledAt = new Date();
    inv.cancelReason = body.reason;
    await inv.save();
    // Its sessions can be billed again.
    await TreatmentSession.updateMany({ invoice: inv._id }, { $unset: { invoice: 1 } });
    await audit(req, { action: 'invoice.cancelled', targetType: 'Invoice', targetId: inv._id, patient: inv.patient });
    realtime.invoicesChanged(inv.patient);
    res.json({ invoice: inv });
  },
);
