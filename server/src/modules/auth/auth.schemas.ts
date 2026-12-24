import { z } from 'zod';
import { NOTIFICATION_TYPES } from '../../models/Notification.js';
import { emailSchema, languageSchema, passwordSchema, phoneSchema } from '../../utils/validation.js';

export const loginSchema = z
  .object({
    /** Email address or phone number. */
    identifier: z.string().trim().min(3).max(254),
    password: z.string().min(1).max(128),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

/** A visitor opening a patient account. The phone is required so the clinic can call back. */
export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'REQUIRED').max(80),
    lastName: z.string().trim().min(1, 'REQUIRED').max(80),
    phone: phoneSchema,
    email: emailSchema.optional(),
    password: passwordSchema,
    preferredLanguage: languageSchema.default('fr'),
  })
  .strict();

/** How the phone app presents its refresh token, where browsers use a cookie. */
export const mobileTokenSchema = z.object({ refreshToken: z.string().min(20).max(200) }).strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((d) => d.currentPassword !== d.newPassword, { message: 'PASSWORD_UNCHANGED', path: ['newPassword'] });

export const updateMeSchema = z
  .object({
    preferredLanguage: languageSchema.optional(),
    notificationSettings: z
      .object({
        sound: z.boolean().optional(),
        desktop: z.boolean().optional(),
        mutedTypes: z.array(z.enum(NOTIFICATION_TYPES)).max(NOTIFICATION_TYPES.length).optional(),
        email: z.boolean().optional(),
        whatsapp: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
