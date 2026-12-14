import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

/**
 * Amounts are integers in millimes (1 TND = 1000 millimes) so that sums are exact.
 */
export const PAYMENT_METHODS = ['cash', 'card', 'cheque', 'transfer', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const INVOICE_STATUSES = ['unpaid', 'partially_paid', 'paid', 'cancelled'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface IInvoiceItem {
  _id: Types.ObjectId;
  description: string;
  quantity: number;
  unitPrice: number;
  session?: Types.ObjectId;
}

export interface IPayment {
  _id: Types.ObjectId;
  amount: number;
  date: Date;
  method: PaymentMethod;
  reference?: string;
  recordedBy: Types.ObjectId;
}

export interface IInvoice {
  _id: Types.ObjectId;
  number: string;
  patient: Types.ObjectId;
  issueDate: Date;
  dueDate?: Date;
  currency: 'TND';
  items: IInvoiceItem[];
  payments: IPayment[];
  total: number;
  paid: number;
  balance: number;
  status: InvoiceStatus;
  notes?: string;
  cancelledAt?: Date;
  cancelReason?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type InvoiceDocument = HydratedDocument<IInvoice>;

const idTransform = {
  transform(_doc: unknown, ret: Record<string, unknown>) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const itemSchema = new Schema<IInvoiceItem>(
  {
    description: { type: String, required: true, trim: true, maxlength: 200 },
    quantity: { type: Number, required: true, min: 1, max: 1000 },
    unitPrice: { type: Number, required: true, min: 0, max: 100_000_000 },
    session: { type: Schema.Types.ObjectId, ref: 'TreatmentSession' },
  },
  { toJSON: idTransform },
);

const paymentSchema = new Schema<IPayment>(
  {
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    reference: { type: String, trim: true, maxlength: 100 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { toJSON: idTransform },
);

const invoiceSchema = new Schema<IInvoice>(
  {
    number: { type: String, required: true, unique: true },
    patient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date },
    currency: { type: String, enum: ['TND'], default: 'TND' },
    items: {
      type: [itemSchema],
      validate: { validator: (v: unknown[]) => v.length > 0 && v.length <= 100, message: 'ITEMS_REQUIRED' },
    },
    payments: { type: [paymentSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    paid: { type: Number, required: true, min: 0, default: 0 },
    balance: { type: Number, required: true, default: 0 },
    status: { type: String, enum: INVOICE_STATUSES, required: true, default: 'unpaid' },
    notes: { type: String, trim: true, maxlength: 1000 },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 300 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    // Two people recording a payment at once: the second save fails instead of overwriting.
    optimisticConcurrency: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

/** Totals and status are always derived from items and payments, never trusted from input. */
invoiceSchema.pre('validate', function (next) {
  this.total = this.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  this.paid = this.payments.reduce((sum, p) => sum + p.amount, 0);
  this.balance = this.total - this.paid;
  if (this.status !== 'cancelled') {
    this.status = this.paid === 0 ? 'unpaid' : this.paid >= this.total ? 'paid' : 'partially_paid';
  }
  next();
});

invoiceSchema.index({ patient: 1, issueDate: -1 });
invoiceSchema.index({ status: 1, issueDate: -1 });
invoiceSchema.index({ issueDate: -1 });

export const Invoice = model<IInvoice>('Invoice', invoiceSchema);

const counterSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: Number });
const Counter = model('Counter', counterSchema);

/** Sequential, gap-free per year under normal operation: 2027-0001, 2027-0002... */
export async function nextInvoiceNumber(year: number): Promise<string> {
  const c = await Counter.findOneAndUpdate({ _id: `invoice-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `${year}-${String(c!.seq).padStart(4, '0')}`;
}
