import { DateTime } from 'luxon';
import type { EmailContent } from '../../models/OutboundMessage.js';
import type { MessageEvent } from '../../models/MessagingSettings.js';

export type Lang = 'fr' | 'ar' | 'en';

export interface MessageVars {
  /** First name of the person receiving the message. */
  name: string;
  /** Appointment start. */
  start: Date;
  timezone: string;
  clinicName: string;
  clinicPhone?: string;
  /** Main colour of the clinic's site. */
  color: string;
  /** For the team: the patient concerned. */
  patientName?: string;
  reason?: string;
  /** Link to the right page of the app. */
  link: string;
}

const LOCALES: Record<Lang, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-GB' };

export function formatWhen(start: Date, timezone: string, lang: Lang) {
  const dt = DateTime.fromJSDate(start, { zone: timezone }).setLocale(LOCALES[lang]);
  return {
    date: dt.toLocaleString({ weekday: 'long', day: 'numeric', month: 'long' }),
    time: dt.toLocaleString({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  };
}

type Copy = { subject: string; lines: string[]; button: string };
type Builder = (v: MessageVars & { date: string; time: string }) => Copy;

/** Wording of every message, in the three languages of the app. */
const COPY: Record<Lang, Record<MessageEvent | 'test', Builder>> = {
  fr: {
    'appointment.reminder': (v) => ({
      subject: `Rappel : votre séance ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `Nous vous rappelons votre séance de kinésithérapie le ${v.date} à ${v.time}.`, 'En cas d’empêchement, merci de l’annuler dans votre espace ou de nous prévenir.'],
      button: 'Voir mes rendez-vous',
    }),
    'appointment.approved': (v) => ({
      subject: `Rendez-vous confirmé : ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `Votre rendez-vous du ${v.date} à ${v.time} est confirmé.`, ...(v.reason ? [`Message du cabinet : ${v.reason}`] : [])],
      button: 'Voir mes rendez-vous',
    }),
    'appointment.declined': (v) => ({
      subject: `Demande de rendez-vous non retenue (${v.date})`,
      lines: [`Bonjour ${v.name},`, `Votre demande pour le ${v.date} à ${v.time} n’a pas pu être acceptée.`, ...(v.reason ? [`Motif : ${v.reason}`] : []), 'Vous pouvez choisir un autre créneau dans votre espace.'],
      button: 'Choisir un autre créneau',
    }),
    'appointment.booked': (v) => ({
      subject: `Nouveau rendez-vous : ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `Le cabinet vous a réservé un rendez-vous le ${v.date} à ${v.time}.`],
      button: 'Voir mes rendez-vous',
    }),
    'appointment.cancelled_by_clinic': (v) => ({
      subject: `Rendez-vous annulé : ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `Votre rendez-vous du ${v.date} à ${v.time} a été annulé par le cabinet.`, ...(v.reason ? [`Motif : ${v.reason}`] : []), 'Vous pouvez réserver un nouveau créneau dans votre espace.'],
      button: 'Réserver un créneau',
    }),
    'appointment.requested': (v) => ({
      subject: `Nouvelle demande : ${v.patientName}, ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `${v.patientName} demande un rendez-vous le ${v.date} à ${v.time}.`],
      button: 'Ouvrir l’agenda',
    }),
    'appointment.cancelled_by_patient': (v) => ({
      subject: `Annulation : ${v.patientName}, ${v.date} à ${v.time}`,
      lines: [`Bonjour ${v.name},`, `${v.patientName} a annulé son rendez-vous du ${v.date} à ${v.time}.`, ...(v.reason ? [`Motif : ${v.reason}`] : [])],
      button: 'Ouvrir l’agenda',
    }),
    test: (v) => ({
      subject: `Test d’envoi – ${v.clinicName}`,
      lines: ['Bonjour,', 'Cet e-mail confirme que l’envoi depuis la plateforme du cabinet fonctionne.'],
      button: 'Ouvrir la plateforme',
    }),
  },
  en: {
    'appointment.reminder': (v) => ({
      subject: `Reminder: your session on ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `This is a reminder of your physiotherapy session on ${v.date} at ${v.time}.`, 'If you cannot make it, please cancel it in your account or let us know.'],
      button: 'See my appointments',
    }),
    'appointment.approved': (v) => ({
      subject: `Appointment confirmed: ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `Your appointment on ${v.date} at ${v.time} is confirmed.`, ...(v.reason ? [`Message from the clinic: ${v.reason}`] : [])],
      button: 'See my appointments',
    }),
    'appointment.declined': (v) => ({
      subject: `Appointment request not accepted (${v.date})`,
      lines: [`Hello ${v.name},`, `Your request for ${v.date} at ${v.time} could not be accepted.`, ...(v.reason ? [`Reason: ${v.reason}`] : []), 'You can pick another time in your account.'],
      button: 'Pick another time',
    }),
    'appointment.booked': (v) => ({
      subject: `New appointment: ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `The clinic has booked an appointment for you on ${v.date} at ${v.time}.`],
      button: 'See my appointments',
    }),
    'appointment.cancelled_by_clinic': (v) => ({
      subject: `Appointment cancelled: ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `Your appointment on ${v.date} at ${v.time} was cancelled by the clinic.`, ...(v.reason ? [`Reason: ${v.reason}`] : []), 'You can book a new time in your account.'],
      button: 'Book a time',
    }),
    'appointment.requested': (v) => ({
      subject: `New request: ${v.patientName}, ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `${v.patientName} requested an appointment on ${v.date} at ${v.time}.`],
      button: 'Open the agenda',
    }),
    'appointment.cancelled_by_patient': (v) => ({
      subject: `Cancellation: ${v.patientName}, ${v.date} at ${v.time}`,
      lines: [`Hello ${v.name},`, `${v.patientName} cancelled their appointment on ${v.date} at ${v.time}.`, ...(v.reason ? [`Reason: ${v.reason}`] : [])],
      button: 'Open the agenda',
    }),
    test: (v) => ({
      subject: `Test message – ${v.clinicName}`,
      lines: ['Hello,', 'This email confirms that sending from the clinic platform works.'],
      button: 'Open the platform',
    }),
  },
  ar: {
    'appointment.reminder': (v) => ({
      subject: `تذكير: حصتك يوم ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `نذكّرك بحصة العلاج الطبيعي يوم ${v.date} على الساعة ${v.time}.`, 'في حال تعذّر حضورك، يرجى إلغاؤها من حسابك أو إعلامنا.'],
      button: 'مواعيدي',
    }),
    'appointment.approved': (v) => ({
      subject: `تأكيد الموعد: ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `تم تأكيد موعدك يوم ${v.date} على الساعة ${v.time}.`, ...(v.reason ? [`رسالة من العيادة: ${v.reason}`] : [])],
      button: 'مواعيدي',
    }),
    'appointment.declined': (v) => ({
      subject: `تعذّر قبول طلب الموعد (${v.date})`,
      lines: [`مرحبًا ${v.name}،`, `تعذّر قبول طلبك ليوم ${v.date} على الساعة ${v.time}.`, ...(v.reason ? [`السبب: ${v.reason}`] : []), 'يمكنك اختيار موعد آخر من حسابك.'],
      button: 'اختيار موعد آخر',
    }),
    'appointment.booked': (v) => ({
      subject: `موعد جديد: ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `حجزت لك العيادة موعدًا يوم ${v.date} على الساعة ${v.time}.`],
      button: 'مواعيدي',
    }),
    'appointment.cancelled_by_clinic': (v) => ({
      subject: `إلغاء الموعد: ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `ألغت العيادة موعدك يوم ${v.date} على الساعة ${v.time}.`, ...(v.reason ? [`السبب: ${v.reason}`] : []), 'يمكنك حجز موعد جديد من حسابك.'],
      button: 'حجز موعد',
    }),
    'appointment.requested': (v) => ({
      subject: `طلب جديد: ${v.patientName}، ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `${v.patientName} يطلب موعدًا يوم ${v.date} على الساعة ${v.time}.`],
      button: 'فتح الأجندة',
    }),
    'appointment.cancelled_by_patient': (v) => ({
      subject: `إلغاء: ${v.patientName}، ${v.date} على الساعة ${v.time}`,
      lines: [`مرحبًا ${v.name}،`, `ألغى ${v.patientName} موعده يوم ${v.date} على الساعة ${v.time}.`, ...(v.reason ? [`السبب: ${v.reason}`] : [])],
      button: 'فتح الأجندة',
    }),
    test: (v) => ({
      subject: `رسالة تجريبية – ${v.clinicName}`,
      lines: ['مرحبًا،', 'تؤكد هذه الرسالة أن الإرسال من منصة العيادة يعمل.'],
      button: 'فتح المنصة',
    }),
  },
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** A plain, accessible email that renders in every client (inline styles, one column). */
export function buildEmail(event: MessageEvent | 'test', lang: Lang, vars: MessageVars): EmailContent {
  const { date, time } = formatWhen(vars.start, vars.timezone, lang);
  const copy = COPY[lang][event]({ ...vars, date, time });
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const footer = [vars.clinicName, vars.clinicPhone].filter(Boolean).join(' · ');
  const text = [...copy.lines, '', `${copy.button} : ${vars.link}`, '', footer].join('\n');
  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0">
    <tr><td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;font-weight:bold;color:${vars.color}">${escapeHtml(vars.clinicName)}</td></tr>
    <tr><td style="padding:24px;font-size:15px;line-height:1.6" dir="${dir}">
      ${copy.lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`).join('\n      ')}
      <p style="margin:20px 0 0"><a href="${escapeHtml(vars.link)}" style="display:inline-block;background:${vars.color};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">${escapeHtml(copy.button)}</a></p>
    </td></tr>
    <tr><td style="padding:16px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b">${escapeHtml(footer)}</td></tr>
  </table>
</body>
</html>`;
  return { subject: copy.subject, text, html };
}

/** Named parameters every WhatsApp template receives; the templates must use exactly these. */
export function whatsappParams(lang: Lang, vars: MessageVars): Record<string, string> {
  const { date, time } = formatWhen(vars.start, vars.timezone, lang);
  return { patient_name: vars.name, date, time, clinic_name: vars.clinicName };
}

/** Suggested template text for each patient event, shown on the admin page to copy into WhatsApp Manager. */
export const SUGGESTED_TEMPLATES: Record<Lang, Partial<Record<MessageEvent, string>>> = {
  fr: {
    'appointment.reminder': 'Bonjour {{patient_name}}, rappel de votre séance le {{date}} à {{time}} au {{clinic_name}}. En cas d’empêchement, merci de nous prévenir.',
    'appointment.approved': 'Bonjour {{patient_name}}, votre rendez-vous du {{date}} à {{time}} au {{clinic_name}} est confirmé.',
    'appointment.declined': 'Bonjour {{patient_name}}, votre demande pour le {{date}} à {{time}} n’a pas pu être acceptée. Vous pouvez choisir un autre créneau sur la plateforme du {{clinic_name}}.',
    'appointment.booked': 'Bonjour {{patient_name}}, le {{clinic_name}} vous a réservé un rendez-vous le {{date}} à {{time}}.',
    'appointment.cancelled_by_clinic': 'Bonjour {{patient_name}}, votre rendez-vous du {{date}} à {{time}} a été annulé par le {{clinic_name}}.',
  },
  ar: {
    'appointment.reminder': 'مرحبًا {{patient_name}}، نذكّرك بحصتك يوم {{date}} على الساعة {{time}} في {{clinic_name}}. في حال تعذّر حضورك يرجى إعلامنا.',
    'appointment.approved': 'مرحبًا {{patient_name}}، تم تأكيد موعدك يوم {{date}} على الساعة {{time}} في {{clinic_name}}.',
    'appointment.declined': 'مرحبًا {{patient_name}}، تعذّر قبول طلبك ليوم {{date}} على الساعة {{time}}. يمكنك اختيار موعد آخر على منصة {{clinic_name}}.',
    'appointment.booked': 'مرحبًا {{patient_name}}، حجز لك {{clinic_name}} موعدًا يوم {{date}} على الساعة {{time}}.',
    'appointment.cancelled_by_clinic': 'مرحبًا {{patient_name}}، ألغى {{clinic_name}} موعدك يوم {{date}} على الساعة {{time}}.',
  },
  en: {
    'appointment.reminder': 'Hello {{patient_name}}, a reminder of your session on {{date}} at {{time}} at {{clinic_name}}. If you cannot make it, please let us know.',
    'appointment.approved': 'Hello {{patient_name}}, your appointment on {{date}} at {{time}} at {{clinic_name}} is confirmed.',
    'appointment.declined': 'Hello {{patient_name}}, your request for {{date}} at {{time}} could not be accepted. You can pick another time on the {{clinic_name}} platform.',
    'appointment.booked': 'Hello {{patient_name}}, {{clinic_name}} has booked an appointment for you on {{date}} at {{time}}.',
    'appointment.cancelled_by_clinic': 'Hello {{patient_name}}, your appointment on {{date}} at {{time}} was cancelled by {{clinic_name}}.',
  },
};
