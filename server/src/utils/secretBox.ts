import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * AES-256-GCM for secrets kept in the database (Gmail app password, WhatsApp
 * token). Stored as "v1:<iv>:<tag>:<ciphertext>" in base64url, so a database
 * leak alone does not reveal them.
 */
const key = Buffer.from(
  hkdfSync('sha256', env.MESSAGING_ENCRYPTION_KEY ?? env.JWT_REFRESH_SECRET, 'physio-platform', 'messaging-secrets-v1', 32),
);

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join(':');
}

/** Returns null when the value cannot be opened (wrong key, tampered or empty). */
export function openSecret(sealed: string | undefined | null): string | null {
  if (!sealed) return null;
  const [version, iv, tag, data] = sealed.split(':');
  if (version !== 'v1' || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
