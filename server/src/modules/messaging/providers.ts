import nodemailer from 'nodemailer';
import type { EmailContent, WhatsAppContent } from '../../models/OutboundMessage.js';

/** A send that failed. `permanent` means retrying cannot help (bad credentials, invalid number…). */
export class SendError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
    readonly code?: string,
  ) {
    super(message);
  }
}

export interface GmailConfig {
  address: string;
  appPassword: string;
  senderName?: string;
}

export interface WhatsAppConfig {
  phoneNumberId: string;
  accessToken: string;
  apiVersion: string;
}

export interface Transports {
  email(config: GmailConfig, to: string, content: EmailContent): Promise<{ id?: string }>;
  whatsapp(config: WhatsAppConfig, to: string, content: WhatsAppContent): Promise<{ id?: string }>;
}

/** Gmail over SMTP with an app password (needs 2-Step Verification on the Google account). */
async function sendGmail(config: GmailConfig, to: string, content: EmailContent) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.address, pass: config.appPassword.replace(/\s+/g, '') },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  });
  try {
    const info = await transporter.sendMail({
      from: config.senderName ? { name: config.senderName, address: config.address } : config.address,
      to,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    return { id: info.messageId };
  } catch (err) {
    const e = err as { code?: string; responseCode?: number; message?: string };
    // EAUTH/535: wrong address or app password. Other 5xx: the address was refused. Both fail again.
    // 4xx, network errors and Gmail's daily limit (5.4.5) are worth retrying later.
    const dailyLimit = (e.message ?? '').includes('5.4.5');
    const permanent = e.code === 'EAUTH' || (!dailyLimit && typeof e.responseCode === 'number' && e.responseCode >= 500);
    throw new SendError((e.message ?? 'SMTP error').slice(0, 300), permanent, e.code === 'EAUTH' ? 'EMAIL_AUTH_FAILED' : 'EMAIL_SEND_FAILED');
  } finally {
    transporter.close();
  }
}

/** WhatsApp Cloud API: a pre-approved template with named body parameters. */
async function sendWhatsApp(config: WhatsAppConfig, to: string, content: WhatsAppContent) {
  const url = `https://graph.facebook.com/${encodeURIComponent(config.apiVersion)}/${encodeURIComponent(config.phoneNumberId)}/messages`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: content.template,
          language: { code: content.language },
          components: [
            {
              type: 'body',
              parameters: Object.entries(content.params).map(([name, text]) => ({ type: 'text', parameter_name: name, text })),
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    throw new SendError(`Network error: ${(err as Error).message}`.slice(0, 300), false, 'WHATSAPP_SEND_FAILED');
  }
  const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
  if (res.ok && body.messages?.[0]) return { id: body.messages[0].id };
  const message = `${res.status} ${body.error?.code ?? ''} ${body.error?.message ?? 'WhatsApp error'}`.trim().slice(0, 300);
  // 401/403 (token) and 400 (template, number, parameters) will fail again; 429 and 5xx may pass later.
  const permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
  throw new SendError(message, permanent, res.status === 401 || body.error?.code === 190 ? 'WHATSAPP_AUTH_FAILED' : 'WHATSAPP_SEND_FAILED');
}

const realTransports: Transports = { email: sendGmail, whatsapp: sendWhatsApp };
let current: Transports = realTransports;

export function transports(): Transports {
  return current;
}

/** Tests replace the network senders with fakes. */
export function setTransports(t: Transports | null) {
  current = t ?? realTransports;
}
