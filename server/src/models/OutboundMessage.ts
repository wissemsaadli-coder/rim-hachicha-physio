import { Schema, model, type Types } from 'mongoose';
import { MESSAGE_EVENTS, type MessageEvent } from './MessagingSettings.js';

export const CHANNELS = ['email', 'whatsapp'] as const;
export type Channel = (typeof CHANNELS)[number];
/** `skipped`: no longer relevant when its turn came (e.g. a reminder for a cancelled appointment). */
export const OUTBOUND_STATUSES = ['queued', 'sending', 'sent', 'failed', 'skipped'] as const;
export type OutboundStatus = (typeof OUTBOUND_STATUSES)[number];

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

export interface WhatsAppContent {
  template: string;
  language: string;
  /** Named body parameters, e.g. { patient_name: 'Amine', date: 'lundi 21 décembre', time: '08:00' }. */
  params: Record<string, string>;
}

/**
 * One email or WhatsApp message, from queued to sent or failed. Doubles as the
 * delivery log shown to the admin.
 */
export interface IOutboundMessage {
  _id: Types.ObjectId;
  channel: Channel;
  event: MessageEvent | 'test';
  recipient?: Types.ObjectId;
  /** Email address or WhatsApp number in international format without "+". */
  to: string;
  email?: EmailContent;
  whatsapp?: WhatsAppContent;
  appointment?: Types.ObjectId;
  status: OutboundStatus;
  attempts: number;
  nextAttemptAt: Date;
  lockedUntil?: Date;
  lastError?: string;
  providerId?: string;
  sentAt?: Date;
  /** Stops the same message from being queued twice, e.g. "reminder:<appointment>:email". */
  dedupeKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const outboundMessageSchema = new Schema<IOutboundMessage>(
  {
    channel: { type: String, enum: CHANNELS, required: true },
    event: { type: String, enum: [...MESSAGE_EVENTS, 'test'], required: true },
    recipient: { type: Schema.Types.ObjectId, ref: 'User' },
    to: { type: String, required: true, maxlength: 254 },
    email: { subject: String, text: String, html: String },
    whatsapp: { template: String, language: String, params: { type: Schema.Types.Mixed } },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    status: { type: String, enum: OUTBOUND_STATUSES, default: 'queued' },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: () => new Date() },
    lockedUntil: { type: Date },
    lastError: { type: String, maxlength: 500 },
    providerId: { type: String, maxlength: 200 },
    sentAt: { type: Date },
    dedupeKey: { type: String },
  },
  { timestamps: true },
);

outboundMessageSchema.index({ status: 1, nextAttemptAt: 1 });
outboundMessageSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
// The log keeps a year of history; the same index serves newest-first listing.
outboundMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600, name: 'ttl_one_year' });

export const OutboundMessage = model<IOutboundMessage>('OutboundMessage', outboundMessageSchema);
