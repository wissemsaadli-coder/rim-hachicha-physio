import { isValidObjectId } from 'mongoose';
import { z } from 'zod';

export const objectId = z.string().refine((v) => isValidObjectId(v), { message: 'INVALID_ID' });

/** At least 10 chars, with a letter and a digit. Max 128 to bound hashing cost. */
export const passwordSchema = z
  .string()
  .min(10, 'PASSWORD_TOO_SHORT')
  .max(128, 'PASSWORD_TOO_LONG')
  .refine((v) => /[A-Za-zÀ-ɏ؀-ۿ]/.test(v) && /\d/.test(v), 'PASSWORD_TOO_WEAK');

export const emailSchema = z.string().trim().toLowerCase().email('INVALID_EMAIL').max(254);

/** International format, e.g. +216 20 123 456. Spaces, dashes and dots are stripped. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.\-()]/g, ''))
  .refine((v) => /^\+?\d{8,15}$/.test(v), 'INVALID_PHONE');

export const languageSchema = z.enum(['fr', 'ar', 'en']);

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
