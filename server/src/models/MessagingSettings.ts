import { Schema, model } from 'mongoose';

/** Events that can be sent by email or WhatsApp, on top of the in-app notification. */
export const MESSAGE_EVENTS = [
  'appointment.reminder',
  'appointment.approved',
  'appointment.declined',
  'appointment.booked',
  'appointment.cancelled_by_clinic',
  // To the team, by email only.
  'appointment.requested',
  'appointment.cancelled_by_patient',
] as const;
export type MessageEvent = (typeof MESSAGE_EVENTS)[number];

/** Events meant for patients, the only ones sent on WhatsApp. */
export const PATIENT_EVENTS: MessageEvent[] = [
  'appointment.reminder',
  'appointment.approved',
  'appointment.declined',
  'appointment.booked',
  'appointment.cancelled_by_clinic',
];

export interface IMessagingSettings {
  key: 'messaging';
  email: {
    enabled: boolean;
    /** The Gmail or Google Workspace address that sends, e.g. cabinet.exemple@gmail.com. */
    gmailAddress?: string;
    senderName?: string;
    /** 16-character Google app password, encrypted (see utils/secretBox). */
    appPasswordSealed?: string;
  };
  whatsapp: {
    enabled: boolean;
    /** "Phone number ID" from Meta's WhatsApp Manager, not the phone number itself. */
    phoneNumberId?: string;
    /** Permanent access token of a system user, encrypted. */
    accessTokenSealed?: string;
    apiVersion: string;
    /** Added to local numbers such as 98 765 432. */
    defaultCountryCode: string;
    /** Approved template name for each patient event; an event without one is not sent. */
    templates: Partial<Record<MessageEvent, string>>;
    /** WhatsApp language code of the templates for each app language. */
    languages: { fr: string; ar: string; en: string };
  };
  reminders: { enabled: boolean; hoursBefore: number };
  /** Events sent outside the app. */
  events: MessageEvent[];
  updatedAt: Date;
}

const messagingSettingsSchema = new Schema<IMessagingSettings>(
  {
    key: { type: String, enum: ['messaging'], default: 'messaging', unique: true },
    email: {
      enabled: { type: Boolean, default: false },
      gmailAddress: { type: String, trim: true, lowercase: true, maxlength: 254 },
      senderName: { type: String, trim: true, maxlength: 100 },
      appPasswordSealed: { type: String, select: false },
    },
    whatsapp: {
      enabled: { type: Boolean, default: false },
      phoneNumberId: { type: String, trim: true, maxlength: 40 },
      accessTokenSealed: { type: String, select: false },
      apiVersion: { type: String, default: 'v26.0', trim: true, maxlength: 10 },
      defaultCountryCode: { type: String, default: '216', trim: true, maxlength: 4 },
      templates: { type: Schema.Types.Mixed, default: () => ({}) },
      languages: {
        fr: { type: String, default: 'fr', maxlength: 10 },
        ar: { type: String, default: 'ar', maxlength: 10 },
        en: { type: String, default: 'en', maxlength: 10 },
      },
    },
    reminders: {
      enabled: { type: Boolean, default: true },
      hoursBefore: { type: Number, default: 24, min: 1, max: 168 },
    },
    events: { type: [{ type: String, enum: MESSAGE_EVENTS }], default: () => [...MESSAGE_EVENTS] },
  },
  { timestamps: { createdAt: false, updatedAt: true }, minimize: false },
);

export const MessagingSettings = model<IMessagingSettings>('MessagingSettings', messagingSettingsSchema);

/** The single settings document, with the sealed secrets when asked for. */
export async function getMessagingSettings(withSecrets = false) {
  const query = MessagingSettings.findOneAndUpdate(
    { key: 'messaging' },
    { $setOnInsert: { key: 'messaging' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  if (withSecrets) query.select('+email.appPasswordSealed +whatsapp.accessTokenSealed');
  return query.orFail();
}
